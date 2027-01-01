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
import { formatDateTime, formatList } from "@szumworks/shared/i18n/language";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { Run, RunDetails, RunQuestion, RunStep } from "@szumworks/shared/schemas/run";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { CiState, DecisionKind, RunStatus, RunStepStatus } from "@szumworks/shared/types/run";
import { makesChange } from "@szumworks/shared/utils/flow";
import { Link } from "@tanstack/react-router";
import { CircleAlertIcon, ExternalLinkIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { ConfirmButton } from "~/components/ui/confirm-button";
import { TextAreaField } from "~/components/ui/text-fields";
import { answerRun, decideRun, mergeRun, retryRun } from "../api/runs";
import { CI_VARIANTS } from "../constants/labels";
import { useRunAction } from "../hooks/use-run";
import { FailureAlert } from "./failure-alert";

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
  /** Questions without an answer, this one included. */
  left: number;
};

function QuestionPanel({ run, question, left, act, pending }: QuestionPanelProps) {
  const { t } = useTranslation("runs");
  const [answer, setAnswer] = React.useState("");

  return (
    <Panel
      description={left > 1 ? t("question.left", { count: left }) : t("question.hint")}
      title={t("question.title")}
    >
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

type DecideProps = ActionProps & {
  openedAt: string;
  /** The step on the screen, so a decision never lands on a newer one. */
  stepId: string | undefined;
};

type SendBackProps = DecideProps & {
  /** Who gets the note. */
  noteHint?: string;
};

type NoteFormProps = SendBackProps & {
  onCancel(): void;
};

function NoteForm({ run, openedAt, stepId, noteHint, act, pending, onCancel }: NoteFormProps) {
  const { t } = useTranslation(["runs", "common"]);
  const [note, setNote] = React.useState("");
  const field = React.useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  /** The button that opened the form is gone, and the focus with it. */
  React.useEffect(() => field.current?.focus(), []);

  return (
    <>
      <TextAreaField
        description={noteHint ?? t("decision.noteHint")}
        label={t("decision.note")}
        onValueChange={setNote}
        ref={field}
        value={note}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={note.trim() === ""}
          loading={pending}
          onClick={() => act(() => decideRun(run.id, { kind: DecisionKind.SEND_BACK, openedAt, reason: note, stepId }))}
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

/** What discarding takes away, by what the run was making. */
function useDiscardTexts(flow: RunFlow): { title: string; description: string } {
  const { t } = useTranslation("runs");
  if (flow === RunFlow.FEATURE) return { description: t("discard.featureHint"), title: t("discard.featureTitle") };
  return makesChange(flow)
    ? { description: t("discard.hint"), title: t("discard.title") }
    : { description: t("discard.reportHint"), title: t("discard.reportTitle") };
}

function Discard({ run, openedAt, stepId, act, pending }: DecideProps) {
  const { t } = useTranslation("runs");
  const { title, description } = useDiscardTexts(run.flow);

  return (
    <ConfirmButton
      description={description}
      disabled={pending}
      label={t("discard.label")}
      onConfirm={() => act(() => decideRun(run.id, { kind: DecisionKind.DISCARD, openedAt, reason: "", stepId }))}
      title={title}
    />
  );
}

type DecisionPanelProps = DecideProps & {
  details: RunDetails;
};

function DecisionPanel({ details, ...props }: DecisionPanelProps) {
  const { t } = useTranslation("runs");
  const { act, openedAt, pending, run, stepId } = props;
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
            onClick={() => act(() => decideRun(run.id, { kind: DecisionKind.APPROVE, openedAt, reason: "", stepId }))}
          >
            {t("decision.approve")}
          </Button>
        }
        {...props}
      >
        <Discard {...props} />
      </Actions>
    </Panel>
  );
}

type DocumentPanelProps = DecideProps & {
  canApprove: boolean;
  document: "plan" | "spec";
};

/** The document itself is right below, so the panel only says what the approval starts. */
function DocumentPanel({ canApprove, document, ...props }: DocumentPanelProps) {
  const { t } = useTranslation("runs");
  const { act, openedAt, pending, run, stepId } = props;

  return (
    <Panel
      description={canApprove ? t(`decision.${document}.hint`) : undefined}
      title={t(`decision.${document}.title`)}
    >
      {canApprove ? null : (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("decision.documentBroken")}</AlertTitle>
        </Alert>
      )}
      <Actions
        accept={
          <Button
            disabled={!canApprove}
            loading={pending}
            onClick={() => act(() => decideRun(run.id, { kind: DecisionKind.APPROVE, openedAt, reason: "", stepId }))}
          >
            {t(`decision.${document}.approve`)}
          </Button>
        }
        noteHint={t(`decision.${document}.noteHint`)}
        {...props}
      >
        <Discard {...props} />
      </Actions>
    </Panel>
  );
}

function PublishedPanel(props: DecideProps) {
  const { t } = useTranslation("runs");
  const { act, pending, run } = props;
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
        {...props}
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

function HaltedPanel(props: DecideProps) {
  const { t } = useTranslation("runs");
  const { act, pending, run } = props;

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
        <Discard {...props} />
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
  steps: Array<RunStep>;
};

/** Research has several members at work at once. */
function useWorkingText(steps: Array<RunStep>): string {
  const { t } = useTranslation("runs");
  const running = steps.filter((item) => item.status === RunStepStatus.RUNNING);
  const step = running[0] ?? steps.at(-1);
  if (!step) return t("starting");
  const name = t(`steps.${step.kind}`);
  const members = running.flatMap((item) => item.memberName ?? []);
  if (members.length > 1) {
    return t("nowSeveral", { members: formatList(members), step: name });
  }
  if (!step.memberName) return name;
  return step.modulePath
    ? t("now", { context: "module", member: step.memberName, module: step.modulePath, step: name })
    : t("now", { member: step.memberName, step: name });
}

function WorkingNow({ steps }: WorkingNowProps) {
  const text = useWorkingText(steps);

  return (
    <Item role="status" variant="muted">
      <ItemMedia>
        <Spinner />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{text}</ItemTitle>
      </ItemContent>
    </Item>
  );
}

type FinishedProps = {
  run: Run;
  /** One of those after which nothing more happens. */
  status: "closed" | "discarded" | "merged" | "planned" | "reported";
};

function Finished({ run, status }: FinishedProps) {
  const { t } = useTranslation("runs");

  if (status === RunStatus.DISCARDED && !makesChange(run.flow)) {
    return (
      <p className="text-body-default">
        {run.flow === RunFlow.FEATURE ? t("finished.featureDiscarded") : t("finished.reportDiscarded")}
      </p>
    );
  }
  return (
    <div className="flex flex-col items-start gap-4">
      <p className="text-body-default">{t(`finished.${status}`)}</p>
      {status === RunStatus.PLANNED ? (
        <Button asChild>
          <Link search={{ task: run.taskId }} to="/tasks">
            {t("finished.toFeature")}
          </Link>
        </Button>
      ) : null}
    </div>
  );
}

type NextStepProps = {
  details: RunDetails;
};

/** What the run is doing or what it needs from the user, with the actions for it. */
export function NextStep({ details }: NextStepProps) {
  const { t } = useTranslation("runs");
  const { canApprove, hold, run, steps, questions } = details;
  const { mutate: act, isPending: pending } = useRunAction();
  /** When the user first saw the run in this state, for the time a review takes. */
  const [openedAt] = React.useState(() => new Date().toISOString());
  const last = steps.at(-1);
  const props = { act, openedAt, pending, run, stepId: last?.id };

  switch (run.status) {
    case RunStatus.RUNNING:
      return <WorkingNow steps={steps} />;
    case RunStatus.WAITING_ANSWER: {
      const open = questions.filter((item) => item.answer === null);
      const [question] = open;
      return question ? <QuestionPanel key={question.id} left={open.length} question={question} {...props} /> : null;
    }
    case RunStatus.WAITING_DECISION:
      if (last?.kind === RunStepKind.SPEC_APPROVAL) {
        return <DocumentPanel canApprove={canApprove} document="spec" {...props} />;
      }
      if (last?.kind === RunStepKind.PLAN_APPROVAL) {
        return <DocumentPanel canApprove={canApprove} document="plan" {...props} />;
      }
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
