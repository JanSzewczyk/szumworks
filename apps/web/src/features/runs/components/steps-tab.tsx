import {
  Alert,
  AlertDescription,
  AlertTitle,
  Separator,
  Spinner,
  Stepper,
  StepperContent,
  StepperDescription,
  StepperIndicator,
  StepperItem,
  StepperList,
  StepperSeparator,
  StepperTitle,
  StepperTrigger
} from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { Run, RunEvent, RunStep } from "@szumworks/shared/schemas/run";
import { RunStepStatus } from "@szumworks/shared/types/run";
import i18next from "i18next";
import { CheckIcon, CircleAlertIcon, ClockIcon, MinusIcon, PauseIcon, XIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { GateSteps } from "~/components/ui/gate-steps";
import { formatDuration, formatUsd } from "~/utils/format";
import { STEP_CLASSES } from "../constants/labels";
import { isUserStep, type StepView, stepViews } from "../utils/run-view";
import { FailureAlert } from "./failure-alert";
import { RunLog } from "./run-log";

type StepIconProps = {
  status: StepView["status"];
};

function StepIcon({ status }: StepIconProps) {
  switch (status) {
    case RunStepStatus.PASSED:
      return <CheckIcon className="size-4" />;
    case RunStepStatus.FAILED:
      return <XIcon className="size-4" />;
    case RunStepStatus.INTERRUPTED:
      return <PauseIcon className="size-4" />;
    case RunStepStatus.RUNNING:
      return <Spinner />;
    case RunStepStatus.WAITING:
      return <ClockIcon className="size-4" />;
    default:
      return <MinusIcon className="size-4" />;
  }
}

type AttemptResultProps = {
  step: RunStep;
};

function AttemptResult({ step: { gate, result, revertedFiles } }: AttemptResultProps) {
  const { t } = useTranslation("runs");

  return (
    <>
      {revertedFiles.length > 0 ? (
        <Alert>
          <CircleAlertIcon />
          <AlertTitle>{t("reverted")}</AlertTitle>
          <AlertDescription className="wrap-anywhere">{revertedFiles.join(", ")}</AlertDescription>
        </Alert>
      ) : null}
      {result?.notes ? <p className="text-body-default wrap-anywhere whitespace-pre-wrap">{result.notes}</p> : null}
      {gate && gate.length > 0 ? <GateSteps steps={gate} /> : null}
    </>
  );
}

/** What is known about a pass of a step, in the order it is shown. */
function attemptFacts(step: RunStep, round: string | null): Array<string> {
  return [
    round,
    step.model,
    formatDateTime(step.startedAt, "short"),
    step.durationMs === null ? null : formatDuration(step.durationMs),
    step.turns === 0 ? null : i18next.t("runs:turns", { count: step.turns }),
    step.costUsd === 0 ? null : formatUsd(step.costUsd)
  ].filter((fact) => fact !== null);
}

type AttemptProps = {
  step: RunStep;
  events: Array<RunEvent>;
  /** Tells repeated passes of the step apart. */
  numbered: boolean;
  transcriptHref: string | null;
};

function Attempt({ step, events, numbered, transcriptHref }: AttemptProps) {
  const { t } = useTranslation("runs");
  const round = t("attempt", { attempt: step.attempt, round: step.round + 1 });
  /** Members who share the step are told apart by their names. */
  const shared = step.part === null ? null : step.memberName;
  const repeated = step.round + step.attempt > 1 ? round : null;
  const facts = attemptFacts(step, shared === null ? step.memberName : repeated);

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        {numbered ? <h3 className="text-heading-h4">{shared ?? round}</h3> : null}
        <ul className="text-mute flex flex-wrap gap-x-4">
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </div>
      {step.failure ? <FailureAlert failure={step.failure} /> : null}
      <AttemptResult step={step} />
      {step.memberId === null ? null : <RunLog events={events} running={step.status === RunStepStatus.RUNNING} />}
      {transcriptHref ? (
        <a className="text-primary-text self-start" href={transcriptHref} rel="noreferrer" target="_blank">
          {t("transcript")}
        </a>
      ) : null}
    </section>
  );
}

type StepsTabProps = {
  run: Pick<Run, "flow" | "flowPlan" | "modulePaths">;
  steps: Array<RunStep>;
  log: Array<RunEvent>;
  /** The whole session of a step, where it can be read. */
  transcriptUrl?(step: RunStep): string | null;
};

/** What happened step by step. It shows the step that runs now until the user picks another one. */
export function StepsTab({ run, steps, log, transcriptUrl }: StepsTabProps) {
  const { t } = useTranslation("runs");
  const [picked, setPicked] = React.useState<string | null>(null);
  const views = stepViews(steps, run);
  const latest = steps.findLast((step) => !isUserStep(run, step.kind));
  const open = views.find(({ attempts }) => latest !== undefined && attempts.includes(latest));

  return (
    <Stepper
      activationMode="manual"
      className="flex-col md:flex-row md:items-start"
      onValueChange={setPicked}
      orientation="vertical"
      value={picked ?? open?.key ?? ""}
    >
      <StepperList className="shrink-0 md:w-56">
        {views.map(({ key, kind, modulePath, status, attempts }) => (
          <StepperItem disabled={attempts.length === 0} key={key} value={key}>
            <StepperTrigger className="not-last:pb-4">
              <StepperIndicator
                className={cn(
                  "data-[state=active]:ring-ring ring-offset-background ring-offset-2 data-[state=active]:ring-2",
                  STEP_CLASSES[status]
                )}
              >
                <StepIcon status={status} />
              </StepperIndicator>
              <div className="flex flex-col gap-1 text-left">
                <StepperTitle>{t(`steps.${kind}`)}</StepperTitle>
                {modulePath ? <span className="text-small wrap-anywhere">{modulePath}</span> : null}
                <StepperDescription>{t(`stepStatus.${status}`)}</StepperDescription>
              </div>
            </StepperTrigger>
            <StepperSeparator className="absolute inset-y-0 top-5 left-3.5 -z-10 -order-1 h-full -translate-x-1/2" />
          </StepperItem>
        ))}
      </StepperList>
      {views.map(({ key, kind, modulePath, attempts }) => (
        <StepperContent className="flex min-w-0 flex-1 flex-col gap-6" key={key} value={key}>
          <div className="flex flex-col gap-1">
            <h2 className="text-heading-h3">{t(`steps.${kind}`)}</h2>
            {modulePath ? <p className="text-mute wrap-anywhere">{modulePath}</p> : null}
          </div>
          {attempts.toReversed().map((step, index) => (
            <React.Fragment key={step.id}>
              {index > 0 ? <Separator /> : null}
              <Attempt
                events={log.filter((event) => event.stepId === step.id)}
                numbered={attempts.length > 1}
                step={step}
                transcriptHref={transcriptUrl?.(step) ?? null}
              />
            </React.Fragment>
          ))}
        </StepperContent>
      ))}
    </Stepper>
  );
}
