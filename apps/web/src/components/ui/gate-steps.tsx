import { Button, Collapsible, CollapsibleContent, CollapsibleTrigger, Spinner } from "@szum-tech/design-system";
import type { GateStep } from "@szumworks/shared/schemas/project";
import { StepStatus } from "@szumworks/shared/types/project";
import {
  ChevronRightIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleSlashIcon,
  CircleXIcon,
  type LucideIcon
} from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { formatDuration } from "~/utils/format";
import { Elapsed } from "./elapsed";
import { StepOutput } from "./step-output";

const STEP_ICONS: Record<Exclude<GateStep["status"], "running">, { icon: LucideIcon; className: string }> = {
  [StepStatus.PENDING]: { className: "text-muted-foreground", icon: CircleDashedIcon },
  [StepStatus.PASSED]: { className: "text-success", icon: CircleCheckIcon },
  [StepStatus.FAILED]: { className: "text-error", icon: CircleXIcon },
  [StepStatus.SKIPPED]: { className: "text-muted-foreground", icon: CircleSlashIcon }
};

type StepIconProps = {
  status: GateStep["status"];
};

function StepIcon({ status }: StepIconProps) {
  const { t } = useTranslation("projects");
  const label = t(`gate.step.${status}`);

  if (status === StepStatus.RUNNING) return <Spinner aria-label={label} className="text-primary-text size-4" />;
  const { icon: Icon, className } = STEP_ICONS[status];
  return <Icon aria-label={label} className={`size-4 ${className}`} role="img" />;
}

type StepRowProps = {
  step: GateStep;
  /** Whether anything has run: before that no step is waiting for another. */
  started: boolean;
  openFailed: boolean;
};

function StepRow({ step, started, openFailed }: StepRowProps) {
  const { t } = useTranslation("projects");
  const { command, durationMs, exitCode, output, startedAt, status } = step;
  /** `null` until the user opens or closes it, so a step that fails on screen opens by itself. */
  const [toggled, setToggled] = React.useState<boolean | null>(null);

  function note(): React.ReactNode {
    if (status === StepStatus.SKIPPED) return t("gate.skipped");
    if (status === StepStatus.PENDING) return started ? t("gate.waiting") : "";
    if (status === StepStatus.RUNNING) return startedAt ? <Elapsed since={startedAt}>{(time) => time}</Elapsed> : "";
    const time = durationMs === null ? "" : formatDuration(durationMs);
    /** With an output the code stands above it. */
    const code = output || exitCode === null || exitCode === 0 ? "" : t("gate.exitCode", { code: exitCode });
    return [time, code].filter(Boolean).join(", ");
  }

  return (
    <Collapsible asChild onOpenChange={setToggled} open={toggled ?? (openFailed && status === StepStatus.FAILED)}>
      <li className="group flex flex-col">
        <div className="grid grid-cols-[1rem_minmax(0,1fr)_auto_1.5rem] items-center gap-3 px-4 py-1">
          <StepIcon status={status} />
          <code
            className={`text-code justify-self-start py-1 break-all ${status === StepStatus.PENDING ? "text-muted-foreground" : ""}`}
          >
            {command}
          </code>
          <span className="text-mute tabular-nums">{note()}</span>
          {output ? (
            <CollapsibleTrigger asChild>
              <Button aria-label={t("gate.output", { command })} size="icon-xs" variant="ghost">
                <ChevronRightIcon className="group-data-[state=open]:rotate-90" />
              </Button>
            </CollapsibleTrigger>
          ) : null}
        </div>
        <CollapsibleContent>
          <StepOutput exitCode={exitCode} output={output} />
        </CollapsibleContent>
      </li>
    </Collapsible>
  );
}

type Lane = {
  /** `null` for the steps of the whole repository. */
  module: string | null;
  isPreparation: boolean;
  steps: Array<GateStep>;
};

/** Steps that run in the same place, in the order they run. */
function lanes(steps: Array<GateStep>, prepareCommand: string): Array<Lane> {
  const result: Array<Lane> = [];
  for (const [index, step] of steps.entries()) {
    const isPreparation = index === 0 && step.module === null && step.command === prepareCommand;
    const last = result.at(-1);
    if (last && !last.isPreparation && !isPreparation && last.module === step.module) last.steps.push(step);
    else result.push({ isPreparation, module: step.module, steps: [step] });
  }
  return result;
}

type StepLaneProps = {
  lane: Lane;
  started: boolean;
  openFailed: boolean;
  moduleName?(path: string): string | undefined;
};

function StepLane({ lane: { module, isPreparation, steps }, started, openFailed, moduleName }: StepLaneProps) {
  const { t } = useTranslation("projects");
  const id = React.useId();
  const place = module === null ? t("gate.wholeRepository") : (moduleName?.(module) ?? module);
  const title = isPreparation ? t("gate.preparation") : place;
  const path = module !== null && module !== "." && module !== place ? module : null;

  return (
    <div className="border-border pb-3 not-first:border-t">
      <p className="flex flex-wrap items-baseline gap-x-3 px-4 pt-4 pb-1" id={id}>
        <span className="text-body-sm font-semibold">{title}</span>
        {isPreparation ? <span className="text-small">{t("gate.preparationHint")}</span> : null}
        {path ? <code className="text-code text-muted-foreground">{path}</code> : null}
      </p>
      <ol aria-labelledby={id}>
        {steps.map((step) => (
          <StepRow key={`${step.cwd}:${step.command}`} openFailed={openFailed} started={started} step={step} />
        ))}
      </ol>
    </div>
  );
}

type GateStepsProps = {
  steps: Array<GateStep>;
  /** Name of a module by its path; the path itself when there is none. */
  moduleName?(path: string): string | undefined;
  /** Sets the preparation apart from the gate of the whole repository, which runs in the same place. */
  prepareCommand?: string;
  /** Shows the output of a failed command at once. */
  openFailed?: boolean;
};

/** The commands of a gate with their results, grouped by where they run. */
export function GateSteps({ steps, moduleName, prepareCommand = "", openFailed = false }: GateStepsProps) {
  const started = steps.some((step) => step.status !== StepStatus.PENDING);

  return (
    <div className="border-border bg-card flex flex-col rounded border">
      {lanes(steps, prepareCommand).map((lane) => (
        <StepLane
          key={`${lane.isPreparation}:${lane.steps[0]?.cwd}:${lane.steps[0]?.command}`}
          lane={lane}
          moduleName={moduleName}
          openFailed={openFailed}
          started={started}
        />
      ))}
    </div>
  );
}
