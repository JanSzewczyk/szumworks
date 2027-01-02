import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { CheckKind, CheckOutcome } from "@szumworks/shared/types/check";
import { RunStepKind } from "@szumworks/shared/types/flow";
import { FolderState, ProjectStatus } from "@szumworks/shared/types/project";
import { CiState, RunStatus } from "@szumworks/shared/types/run";
import { TaskPriority, TaskState } from "@szumworks/shared/types/task";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import i18next from "i18next";

/** What waits: decides the icon, the title and the button where a reason stands on its own. */
export const ReasonKind = {
  BLOCKED: "blocked",
  CHECK_TASK: "check-task",
  CI_FAILED: "ci-failed",
  DECISION: "decision",
  GATE_FAILS: "gate-fails",
  MERGE: "merge",
  NO_FOLDER: "no-folder",
  PLAN: "plan",
  QUESTION: "question",
  SPEC: "spec",
  STOPPED: "stopped",
  TASK_BLOCKED: "task-blocked",
  TASK_REVIEW: "task-review",
  UNCHECKED: "unchecked"
} as const;

export type ReasonKind = (typeof ReasonKind)[keyof typeof ReasonKind];

export type Reason = {
  key: string;
  kind: ReasonKind;
  /** The whole sentence, for a list of many projects. */
  text: string;
  /** What it is about without its kind: a task's title or a check's message. */
  subject: string;
  /** Set for a check that could not run, and for a task a check opened. */
  checkKind: CheckKind | null;
  urgent: boolean;
  /** At most one of the ids is set: where the reason leads. */
  taskId: string | null;
  runId: string | null;
};

export type Attention = { project: Project; reasons: Array<Reason> };

type Data = { projects: Array<Project>; tasks: Array<Task>; checks: Array<Check>; runs: Array<RunSummary> };

function waitingReason(state: TaskState): { kind: ReasonKind; label: string } | undefined {
  if (state === TaskState.REVIEW) return { kind: ReasonKind.TASK_REVIEW, label: i18next.t("dashboard:review") };
  return state === TaskState.BLOCKED
    ? { kind: ReasonKind.TASK_BLOCKED, label: i18next.t("dashboard:blocked") }
    : undefined;
}

/** What a run wants from the user, or `null` while it goes on by itself. */
function runReason({
  ci,
  currentStep,
  status,
  task: { title }
}: RunSummary): { kind: ReasonKind; text: string } | null {
  switch (status) {
    case RunStatus.WAITING_ANSWER:
      return { kind: ReasonKind.QUESTION, text: i18next.t("dashboard:runs.question", { title }) };
    case RunStatus.WAITING_DECISION:
      if (currentStep?.kind === RunStepKind.SPEC_APPROVAL) {
        return { kind: ReasonKind.SPEC, text: i18next.t("dashboard:runs.spec", { title }) };
      }
      if (currentStep?.kind === RunStepKind.PLAN_APPROVAL) {
        return { kind: ReasonKind.PLAN, text: i18next.t("dashboard:runs.plan", { title }) };
      }
      return { kind: ReasonKind.DECISION, text: i18next.t("dashboard:runs.decision", { title }) };
    case RunStatus.BLOCKED:
      return { kind: ReasonKind.BLOCKED, text: i18next.t("dashboard:runs.blocked", { title }) };
    case RunStatus.STOPPED:
      return { kind: ReasonKind.STOPPED, text: i18next.t("dashboard:runs.stopped", { title }) };
    case RunStatus.PUBLISHED:
      if (ci === CiState.FAILED) {
        return { kind: ReasonKind.CI_FAILED, text: i18next.t("dashboard:runs.ciFailed", { title }) };
      }
      return ci === CiState.PASSED || ci === CiState.NONE
        ? { kind: ReasonKind.MERGE, text: i18next.t("dashboard:runs.merge", { title }) }
        : null;
    default:
      return null;
  }
}

function runReasons(runs: Array<RunSummary>): Array<Reason> {
  return runs.flatMap((run) => {
    const reason = runReason(run);
    if (!reason) return [];
    /** A question holds work that is already paid for and started. */
    const urgent = run.status === RunStatus.WAITING_ANSWER;
    return [{ ...reason, checkKind: null, key: run.id, runId: run.id, subject: run.task.title, taskId: null, urgent }];
  });
}

/** What is wrong with the project itself. */
function ownReason(kind: ReasonKind, text: string): Reason {
  return { checkKind: null, key: kind, kind, runId: null, subject: "", taskId: null, text, urgent: true };
}

function reasonsFor(project: Project, { tasks, checks, runs }: Data): Array<Reason> {
  const openRuns = runs.filter((run) => run.projectId === project.id && isRunOpen(run.status));
  const fromRuns = runReasons(openRuns);
  /** A project that is off starts nothing, but what it has started still waits. */
  if (!project.enabled) return fromRuns;

  const open = tasks.filter((task) => task.projectId === project.id && task.state !== TaskState.DONE);
  const fromTasks = open
    /** The state of such a task only repeats that of its run. */
    .filter((task) => !openRuns.some((run) => run.taskId === task.id))
    .flatMap((task): Array<Reason> => {
      const waiting = waitingReason(task.state);
      if (!waiting && !task.checkKind) return [];
      return [
        {
          checkKind: waiting ? null : task.checkKind,
          key: task.id,
          kind: waiting?.kind ?? ReasonKind.CHECK_TASK,
          runId: null,
          subject: task.title,
          taskId: task.id,
          text: waiting ? `${waiting.label}: ${task.title}` : task.title,
          urgent: task.priority === TaskPriority.HIGH
        }
      ];
    });
  /** The gate check's own task already says so. */
  const gateReported = open.some((task) => task.checkKind === CheckKind.GATE);
  const own = [
    ...(project.folderState === FolderState.MISSING
      ? [ownReason(ReasonKind.NO_FOLDER, i18next.t("dashboard:noFolder"))]
      : []),
    ...(project.status === ProjectStatus.NEEDS_FIX && !gateReported
      ? [ownReason(ReasonKind.GATE_FAILS, i18next.t("dashboard:gateFails"))]
      : [])
  ];
  const unchecked = checks
    .filter((check) => check.projectId === project.id && check.enabled && check.outcome === CheckOutcome.UNKNOWN)
    .map((check) => ({
      checkKind: check.kind,
      key: check.kind,
      kind: ReasonKind.UNCHECKED,
      runId: null,
      subject: check.message,
      taskId: null,
      text: i18next.t("dashboard:unchecked", {
        check: i18next.t(`schedule:checks.${check.kind}`),
        message: check.message
      }),
      urgent: false
    }));
  return [...fromRuns, ...own, ...fromTasks, ...unchecked].sort((a, b) => Number(b.urgent) - Number(a.urgent));
}

/** Projects that wait on you, the ones with something urgent first. */
export function attention(data: Data): Array<Attention> {
  return data.projects
    .map((project) => ({ project, reasons: reasonsFor(project, data) }))
    .filter(({ reasons }) => reasons.length > 0)
    .sort((a, b) => Number(b.reasons[0]?.urgent) - Number(a.reasons[0]?.urgent));
}

/** Open runs that want nothing from the user now. */
export function working(runs: Array<RunSummary>): Array<RunSummary> {
  return runs.filter((run) => isRunOpen(run.status) && runReason(run) === null);
}
