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
import { type Run, type RunEvent, type RunStep, RunStepStatus } from "@szumworks/shared/run";
import { CheckIcon, CircleAlertIcon, ClockIcon, MinusIcon, PauseIcon, XIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { formatDuration, formatUsd } from "~/components/format";
import { GateSteps } from "~/components/gate-steps";

import { FailureAlert } from "./failure-alert";
import { STEP_CLASSES } from "./labels";
import { RunLog } from "./run-log";
import { isUserStep, type StepView, stepViews } from "./run-view";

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

type AttemptProps = {
  step: RunStep;
  events: Array<RunEvent>;
  /** Tells repeated passes of the step apart. */
  numbered: boolean;
};

function Attempt({ step, events, numbered }: AttemptProps) {
  const { t } = useTranslation("runs");
  const round = t("attempt", { attempt: step.attempt, round: step.round + 1 });
  /** Members who share the step are told apart by their names. */
  const isShared = step.part !== null && step.memberName !== null;
  const title = step.part !== null && step.memberName !== null ? step.memberName : round;
  const facts = [
    isShared ? null : step.memberName,
    isShared && step.round + step.attempt > 1 ? round : null,
    step.model,
    formatDateTime(step.startedAt, "short"),
    step.durationMs === null ? null : formatDuration(step.durationMs),
    step.turns === 0 ? null : t("turns", { count: step.turns }),
    step.costUsd === 0 ? null : formatUsd(step.costUsd)
  ].filter((fact) => fact !== null);
  const running = step.status === RunStepStatus.RUNNING;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        {numbered ? <h3 className="text-heading-h4">{title}</h3> : null}
        <ul className="text-mute flex flex-wrap gap-x-4">
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </div>
      {step.failure ? <FailureAlert failure={step.failure} /> : null}
      {step.revertedFiles.length > 0 ? (
        <Alert>
          <CircleAlertIcon />
          <AlertTitle>{t("reverted")}</AlertTitle>
          <AlertDescription className="wrap-anywhere">{step.revertedFiles.join(", ")}</AlertDescription>
        </Alert>
      ) : null}
      {step.result?.notes ? (
        <p className="text-body-default wrap-anywhere whitespace-pre-wrap">{step.result.notes}</p>
      ) : null}
      {step.gate && step.gate.length > 0 ? <GateSteps steps={step.gate} /> : null}
      {step.memberId === null ? null : <RunLog events={events} running={running} />}
    </section>
  );
}

type StepsTabProps = {
  run: Pick<Run, "flow" | "modulePaths">;
  steps: Array<RunStep>;
  log: Array<RunEvent>;
};

/** What happened step by step. It shows the step that runs now until the user picks another one. */
export function StepsTab({ run, steps, log }: StepsTabProps) {
  const { t } = useTranslation("runs");
  const [picked, setPicked] = React.useState<string | null>(null);
  const views = stepViews(steps, run);
  const latest = steps.findLast((step) => !isUserStep(run.flow, step.kind));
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
              />
            </React.Fragment>
          ))}
        </StepperContent>
      ))}
    </Stepper>
  );
}
