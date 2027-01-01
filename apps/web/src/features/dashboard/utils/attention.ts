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

/** At most one of the ids is set: where the reason leads. */
type Reason = { key: string; text: string; urgent: boolean; taskId: string | null; runId: string | null };

export type Attention = { project: Project; reasons: Array<Reason> };

type Data = { projects: Array<Project>; tasks: Array<Task>; checks: Array<Check>; runs: Array<RunSummary> };

function waitingLabel(state: TaskState): string | undefined {
  if (state === TaskState.REVIEW) return i18next.t("dashboard:review");
  return state === TaskState.BLOCKED ? i18next.t("dashboard:blocked") : undefined;
}

/** What a run wants from the user, or `null` while it goes on by itself. */
function runText({ ci, currentStep, status, task: { title } }: RunSummary): string | null {
  switch (status) {
    case RunStatus.WAITING_ANSWER:
      return i18next.t("dashboard:runs.question", { title });
    case RunStatus.WAITING_DECISION:
      if (currentStep?.kind === RunStepKind.SPEC_APPROVAL) return i18next.t("dashboard:runs.spec", { title });
      if (currentStep?.kind === RunStepKind.PLAN_APPROVAL) return i18next.t("dashboard:runs.plan", { title });
      return i18next.t("dashboard:runs.decision", { title });
    case RunStatus.BLOCKED:
      return i18next.t("dashboard:runs.blocked", { title });
    case RunStatus.STOPPED:
      return i18next.t("dashboard:runs.stopped", { title });
    case RunStatus.PUBLISHED:
      if (ci === CiState.FAILED) return i18next.t("dashboard:runs.ciFailed", { title });
      return ci === CiState.PASSED || ci === CiState.NONE ? i18next.t("dashboard:runs.merge", { title }) : null;
    default:
      return null;
  }
}

function runReasons(runs: Array<RunSummary>): Array<Reason> {
  return runs.flatMap((run) => {
    const text = runText(run);
    /** A question holds work that is already paid for and started. */
    const urgent = run.status === RunStatus.WAITING_ANSWER;
    return text ? [{ key: run.id, runId: run.id, taskId: null, text, urgent }] : [];
  });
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
    .flatMap((task) => {
      const waiting = waitingLabel(task.state);
      if (!waiting && !task.checkKind) return [];
      return [
        {
          key: task.id,
          runId: null,
          taskId: task.id,
          text: waiting ? `${waiting}: ${task.title}` : task.title,
          urgent: task.priority === TaskPriority.HIGH
        }
      ];
    });
  /** The gate check's own task already says so. */
  const gateReported = open.some((task) => task.checkKind === CheckKind.GATE);
  const own = [
    ...(project.folderState === FolderState.MISSING ? [i18next.t("dashboard:noFolder")] : []),
    ...(project.status === ProjectStatus.NEEDS_FIX && !gateReported ? [i18next.t("dashboard:gateFails")] : [])
  ].map((text) => ({ key: text, runId: null, taskId: null, text, urgent: true }));
  const unchecked = checks
    .filter((check) => check.projectId === project.id && check.enabled && check.outcome === CheckOutcome.UNKNOWN)
    .map((check) => ({
      key: check.kind,
      runId: null,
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
  return runs.filter((run) => isRunOpen(run.status) && runText(run) === null);
}
