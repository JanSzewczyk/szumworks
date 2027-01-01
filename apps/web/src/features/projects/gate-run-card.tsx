import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Spinner
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import { type GateRun, GateStatus, type GateStep, type ModuleInput, StepStatus } from "@szumworks/shared/project";
import { useTranslation } from "react-i18next";

const RUN_VARIANTS = {
  [GateStatus.RUNNING]: "primary",
  [GateStatus.PASSED]: "success",
  [GateStatus.FAILED]: "error",
  [GateStatus.INTERRUPTED]: "warning"
} as const;

const STEP_VARIANTS = {
  [StepStatus.PENDING]: "outline",
  [StepStatus.RUNNING]: "primary",
  [StepStatus.PASSED]: "success",
  [StepStatus.FAILED]: "error",
  [StepStatus.SKIPPED]: "secondary"
} as const;

function duration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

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
          {step.durationMs === null ? "" : `, ${duration(step.durationMs)}`}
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

type GateRunCardProps = {
  run: GateRun | null;
  modules: Array<ModuleInput>;
};

export function GateRunCard({ run, modules }: GateRunCardProps) {
  const { t } = useTranslation("projects");

  if (!run) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>{t("gate.never")}</EmptyTitle>
          <EmptyDescription>{t("gate.neverHint")}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {t("gate.title")} <Badge variant={RUN_VARIANTS[run.status]}>{t(`gate.run.${run.status}`)}</Badge>
        </CardTitle>
        <CardDescription>
          {run.ref} ({run.commit.slice(0, 7)}), {formatDateTime(run.startedAt, "medium")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col gap-2">
          {run.steps.map((step) => (
            <StepRow
              key={`${step.cwd}:${step.command}`}
              place={
                step.module === null
                  ? t("gate.wholeRepository")
                  : (modules.find((module) => module.path === step.module)?.name ?? step.module)
              }
              step={step}
            />
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
