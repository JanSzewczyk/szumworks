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
import { type GateRun, GateStatus, type GateStep, type ModuleInput, StepStatus } from "@szumworks/shared";

const RUN = {
  [GateStatus.RUNNING]: { label: "Trwa", variant: "primary" },
  [GateStatus.PASSED]: { label: "Zielona", variant: "success" },
  [GateStatus.FAILED]: { label: "Czerwona", variant: "error" },
  [GateStatus.INTERRUPTED]: { label: "Przerwana", variant: "warning" }
} as const;

const STEP = {
  [StepStatus.PENDING]: { label: "Czeka", variant: "outline" },
  [StepStatus.RUNNING]: { label: "Trwa", variant: "primary" },
  [StepStatus.PASSED]: { label: "OK", variant: "success" },
  [StepStatus.FAILED]: { label: "Błąd", variant: "error" },
  [StepStatus.SKIPPED]: { label: "Pominięte", variant: "secondary" }
} as const;

const dateTime = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short" });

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
  const status = STEP[step.status];

  return (
    <li className="border-border flex flex-col gap-2 rounded border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={status.variant}>{status.label}</Badge>
        {step.status === StepStatus.RUNNING ? <Spinner /> : null}
        <code className="text-code break-all">{step.command}</code>
        <span className="text-mute">
          {place}
          {step.durationMs === null ? "" : `, ${duration(step.durationMs)}`}
          {step.exitCode === null || step.exitCode === 0 ? "" : `, kod ${step.exitCode}`}
        </span>
      </div>
      {step.output ? (
        <details>
          <summary className="text-small cursor-pointer">Wynik polecenia</summary>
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
  if (!run) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>Bramka jeszcze nie działała</EmptyTitle>
          <EmptyDescription>Uruchom ją na próbę. Twój folder roboczy pozostanie bez zmian.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const status = RUN[run.status];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          Bramka na próbę <Badge variant={status.variant}>{status.label}</Badge>
        </CardTitle>
        <CardDescription>
          {run.ref} ({run.commit.slice(0, 7)}), {dateTime.format(new Date(run.startedAt))}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col gap-2">
          {run.steps.map((step) => (
            <StepRow
              key={`${step.cwd}:${step.command}`}
              place={
                step.module === null
                  ? "całe repozytorium"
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
