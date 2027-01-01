import { Badge, Spinner } from "@szum-tech/design-system";
import type { GateStep } from "@szumworks/shared/schemas/project";
import { StepStatus } from "@szumworks/shared/types/project";
import { useTranslation } from "react-i18next";

import { formatDuration } from "~/utils/format";

const STEP_VARIANTS = {
  [StepStatus.PENDING]: "outline",
  [StepStatus.RUNNING]: "primary",
  [StepStatus.PASSED]: "success",
  [StepStatus.FAILED]: "error",
  [StepStatus.SKIPPED]: "secondary"
} as const;

type StepRowProps = {
  step: GateStep;
  /** Name of the module the step runs in, or of the whole repository. */
  place: string;
};

function StepRow({ step, place }: StepRowProps) {
  const { t } = useTranslation("projects");

  return (
    <li className="border-border flex flex-col gap-2 rounded border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={STEP_VARIANTS[step.status]}>{t(`gate.step.${step.status}`)}</Badge>
        {step.status === StepStatus.RUNNING ? <Spinner /> : null}
        <code className="text-code break-all">{step.command}</code>
        <span className="text-mute">
          {place}
          {step.durationMs === null ? "" : `, ${formatDuration(step.durationMs)}`}
          {step.exitCode === null || step.exitCode === 0 ? "" : `, ${t("gate.exitCode", { code: step.exitCode })}`}
        </span>
      </div>
      {step.output ? (
        <details>
          <summary className="text-small cursor-pointer">{t("gate.output")}</summary>
          <pre className="text-code mt-2 max-h-96 overflow-auto whitespace-pre-wrap">{step.output}</pre>
        </details>
      ) : null}
    </li>
  );
}

type GateStepsProps = {
  steps: Array<GateStep>;
  /** Name of a module by its path; the path itself when there is none. */
  moduleName?(path: string): string | undefined;
};

/** The commands of a gate with their results. */
export function GateSteps({ steps, moduleName }: GateStepsProps) {
  const { t } = useTranslation("projects");

  return (
    <ol className="flex flex-col gap-2">
      {steps.map((step) => (
        <StepRow
          key={`${step.cwd}:${step.command}`}
          place={step.module === null ? t("gate.wholeRepository") : (moduleName?.(step.module) ?? step.module)}
          step={step}
        />
      ))}
    </ol>
  );
}
