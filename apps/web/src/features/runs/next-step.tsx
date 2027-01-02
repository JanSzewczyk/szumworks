import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Item,
  ItemContent,
  ItemMedia,
  ItemTitle,
  Spinner,
  Status,
  StatusIndicator,
  StatusLabel
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import {
  CiState,
  DecisionKind,
  makesChange,
  type Run,
  type RunDetails,
  type RunQuestion,
  RunStatus,
  type RunStep
} from "@szumworks/shared/run";
import type { Result } from "@szumworks/shared/service-error";
import { CircleAlertIcon, ExternalLinkIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { answerRun, decideRun, mergeRun, retryRun } from "~/api/runs";
import { ConfirmButton } from "~/components/confirm-button";
import { TextAreaField } from "~/components/text-fields";

import { FailureAlert } from "./failure-alert";
import { CI_VARIANTS } from "./labels";
import { useRunAction } from "./use-run";

type Act = (request: () => Promise<Result<Run>>) => void;

type PanelProps = {
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
};

function Panel({ title, description, children }: PanelProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      {children ? <CardContent className="flex flex-col gap-4">{children}</CardContent> : null}
    </Card>
  );
}

type ActionProps = {
  run: Run;
  act: Act;
  pending: boolean;
};

type QuestionPanelProps = ActionProps & {
  question: RunQuestion;
};

function QuestionPanel({ run, question, act, pending }: QuestionPanelProps) {
  const { t } = useTranslation("runs");
  const [answer, setAnswer] = React.useState("");

  return (
    <Panel description={t("question.hint")} title={t("question.title")}>
      <p className="text-body-default wrap-anywhere whitespace-pre-wrap">{question.question}</p>
      <TextAreaField label={t("question.answer")} onValueChange={setAnswer} value={answer} />
      <Button
        className="self-start"
        disabled={answer.trim() === ""}
        loading={pending}
        onClick={() => act(() => answerRun(run.id, { answer, questionId: question.id }))}
      >
        {t("question.send")}
      </Button>
    </Panel>
  );
}

type SendBackProps = ActionProps & {
  openedAt: string;
};

type NoteFormProps = SendBackProps & {
  onCancel(): void;
};

function NoteForm({ run, openedAt, act, pending, onCancel }: NoteFormProps) {
  const { t } = useTranslation(["runs", "common"]);
  const [note, setNote] = React.useState("");
  const field = React.useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  /** The button that opened the form is gone, and the focus with it. */
  React.useEffect(() => field.current?.focus(), []);

  return (
    <>
      <TextAreaField
        description={t("decision.noteHint")}
        label={t("decision.note")}
        onValueChange={setNote}
        ref={field}
        value={note}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={note.trim() === ""}
          loading={pending}
          onClick={() => act(() => decideRun(run.id, { kind: DecisionKind.SEND_BACK, openedAt, reason: note }))}
        >
          {t("decision.sendBackNow")}
        </Button>
        <Button onClick={onCancel} variant="ghost">
          {t("common:cancel")}
        </Button>
      </div>
    </>
  );
}

type ActionsProps = SendBackProps & {
  /** The action that accepts the change. */
  accept: React.ReactNode;
  /** Actions after "send back". */
  children?: React.ReactNode;
};

/** The note is written in place of the buttons, so the result and the changes stay in sight. */
function Actions({ accept, children, ...props }: ActionsProps) {
  const { t } = useTranslation("runs");
  const [writes, setWrites] = React.useState(false);

  return writes ? (
    <NoteForm onCancel={() => setWrites(false)} {...props} />
  ) : (
    <div className="flex flex-wrap gap-2">
      {accept}
      <Button onClick={() => setWrites(true)} variant="outline">
        {t("decision.sendBack")}
      </Button>
      {children}
    </div>
  );
}

function Discard({ run, openedAt, act, pending }: SendBackProps) {
  const { t } = useTranslation("runs");

  return (
    <ConfirmButton
      description={makesChange(run.flow) ? t("discard.hint") : t("discard.reportHint")}
      disabled={pending}
      label={t("discard.label")}
      onConfirm={() => act(() => decideRun(run.id, { kind: DecisionKind.DISCARD, openedAt, reason: "" }))}
      title={makesChange(run.flow) ? t("discard.title") : t("discard.reportTitle")}
    />
  );
}

type DecisionPanelProps = SendBackProps & {
  details: RunDetails;
};

function DecisionPanel({ details, run, openedAt, act, pending }: DecisionPanelProps) {
  const { t } = useTranslation("runs");
  const { canApprove, repository } = details;
  const obstacle = canApprove ? t("decision.noRepository") : t("decision.gateRed");
  const isReady = canApprove && repository !== null;

  return (
    <Panel
      description={isReady ? t("decision.hint", { branch: run.baseRef.replace("origin/", ""), repository }) : undefined}
      title={t("decision.title")}
    >
      {isReady ? null : (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{obstacle}</AlertTitle>
        </Alert>
      )}
      {run.task.localOnly ? (
        <Alert>
          <CircleAlertIcon />
          <AlertTitle>{t("decision.localOnly")}</AlertTitle>
          <AlertDescription>{t("decision.localOnlyHint")}</AlertDescription>
        </Alert>
      ) : null}
      <Actions
        accept={
          <Button
            disabled={!isReady}
            loading={pending}
            onClick={() => act(() => decideRun(run.id, { kind: DecisionKind.APPROVE, openedAt, reason: "" }))}
          >
            {t("decision.approve")}
          </Button>
        }
        act={act}
        openedAt={openedAt}
        pending={pending}
        run={run}
      >
        <Discard act={act} openedAt={openedAt} pending={pending} run={run} />
      </Actions>
    </Panel>
  );
}

function PublishedPanel({ run, openedAt, act, pending }: SendBackProps) {
  const { t } = useTranslation("runs");
  const ci = run.ci ?? CiState.PENDING;
  const isGreen = ci === CiState.PASSED || ci === CiState.NONE;

  return (
    <Panel description={t(`publish.hints.${ci}`)} title={t("publish.title")}>
      <div className="flex flex-wrap items-center gap-4">
        <Status variant={CI_VARIANTS[ci]}>
          <StatusIndicator />
          <StatusLabel>{t(`publish.ci.${ci}`)}</StatusLabel>
        </Status>
        {run.prUrl ? <PullRequestLink url={run.prUrl} /> : null}
      </div>
      <Actions
        accept={
          <ConfirmButton
            description={t("publish.mergeHint")}
            disabled={!isGreen || pending}
            label={t("publish.merge")}
            onConfirm={() => act(() => mergeRun(run.id))}
            primary
            title={t("publish.mergeTitle")}
          />
        }
        act={act}
        openedAt={openedAt}
        pending={pending}
        run={run}
      />
    </Panel>
  );
}

type PullRequestLinkProps = {
  url: string;
};

export function PullRequestLink({ url }: PullRequestLinkProps) {
  const { t } = useTranslation("runs");

  return (
    <Button asChild className="text-primary-text h-auto px-0" variant="link">
      <a href={url} rel="noreferrer" target="_blank">
        {t("pullRequest", { number: url.split("/").at(-1) ?? "" })}
        <ExternalLinkIcon />
      </a>
    </Button>
  );
}

function HaltedPanel({ run, openedAt, act, pending }: SendBackProps) {
  const { t } = useTranslation("runs");

  return (
    <Panel
      description={run.status === RunStatus.STOPPED ? t("halted.stoppedHint") : t("halted.blockedHint")}
      title={run.status === RunStatus.STOPPED ? t("halted.stopped") : t("halted.blocked")}
    >
      {run.failure ? <FailureAlert failure={run.failure} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button loading={pending} onClick={() => act(() => retryRun(run.id))}>
          {t("halted.retry")}
        </Button>
        <Discard act={act} openedAt={openedAt} pending={pending} run={run} />
      </div>
    </Panel>
  );
}

/** Waits for something outside and goes on by itself. */
function PausedPanel({ run, act, pending }: ActionProps) {
  const { t } = useTranslation("runs");
  const isLimit = run.status === RunStatus.WAITING_LIMIT;

  return (
    <Panel
      description={
        run.resumeAt
          ? t("paused.until", { time: formatDateTime(run.resumeAt, "short") })
          : isLimit
            ? t("paused.limitHint")
            : t("paused.githubHint")
      }
      title={isLimit ? t("paused.limit") : t("paused.github")}
    >
      <Button className="self-start" loading={pending} onClick={() => act(() => retryRun(run.id))} variant="outline">
        {t("paused.now")}
      </Button>
    </Panel>
  );
}

type WorkingNowProps = {
  step: RunStep | undefined;
};

function WorkingNow({ step }: WorkingNowProps) {
  const { t } = useTranslation("runs");

  return (
    <Item role="status" variant="muted">
      <ItemMedia>
        <Spinner />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>
          {step
            ? step.memberName
              ? t("now", { member: step.memberName, step: t(`steps.${step.kind}`) })
              : t(`steps.${step.kind}`)
            : t("starting")}
        </ItemTitle>
      </ItemContent>
    </Item>
  );
}

type FinishedProps = {
  run: Run;
  /** One of those after which nothing more happens. */
  status: "closed" | "discarded" | "merged" | "reported";
};

function Finished({ run, status }: FinishedProps) {
  const { t } = useTranslation("runs");
  const isDroppedReport = status === RunStatus.DISCARDED && !makesChange(run.flow);

  return (
    <p className="text-body-default">{isDroppedReport ? t("finished.reportDiscarded") : t(`finished.${status}`)}</p>
  );
}

type NextStepProps = {
  details: RunDetails;
};

/** What the run is doing or what it needs from the user, with the actions for it. */
export function NextStep({ details }: NextStepProps) {
  const { t } = useTranslation("runs");
  const { hold, run, steps, questions } = details;
  const { mutate: act, isPending: pending } = useRunAction();
  /** When the user first saw the run in this state, for the time a review takes. */
  const [openedAt] = React.useState(() => new Date().toISOString());
  const props = { act, openedAt, pending, run };

  switch (run.status) {
    case RunStatus.RUNNING:
      return <WorkingNow step={steps.at(-1)} />;
    case RunStatus.WAITING_ANSWER: {
      const question = questions.findLast((item) => item.answer === null);
      return question ? <QuestionPanel key={question.id} question={question} {...props} /> : null;
    }
    case RunStatus.WAITING_DECISION:
      return <DecisionPanel details={details} {...props} />;
    case RunStatus.PUBLISHED:
      return <PublishedPanel {...props} />;
    case RunStatus.BLOCKED:
    case RunStatus.STOPPED:
      return <HaltedPanel {...props} />;
    case RunStatus.WAITING_GITHUB:
    case RunStatus.WAITING_LIMIT:
      return <PausedPanel {...props} />;
    case RunStatus.WAITING_SLOT:
      return <Panel description={hold ? t(`holds.${hold}`) : undefined} title={t("paused.slot")} />;
    default:
      return <Finished run={run} status={run.status} />;
  }
}
