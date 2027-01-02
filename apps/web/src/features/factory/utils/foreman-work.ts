import type { FactoryState } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import type { WorkItem } from "@szumworks/shared/schemas/work";
import { type HeldReason, HoldReason } from "@szumworks/shared/types/factory";
import type { LineKind } from "@szumworks/shared/types/project";
import { RunStatus } from "@szumworks/shared/types/run";
import type { TaskPriority } from "@szumworks/shared/types/task";
import { WorkAgent, WorkState } from "@szumworks/shared/types/work";
import { isOnHold } from "@szumworks/shared/utils/factory";
import { makesChange } from "@szumworks/shared/utils/flow";
import { isRoutine } from "@szumworks/shared/utils/routine";
import { isRunOpen } from "@szumworks/shared/utils/run-status";

import { working } from "~/utils/attention";

const LAST_RUNS = 3;

type Factory = Pick<FactoryState, "activeRunIds" | "enabled" | "limits">;

/** A task that will not start until something changes. */
export type HeldTask = WorkItem & { reason: HeldReason; taskId: string };

export type ForemanWork = {
  /** Runs that take a place, in the order they began. */
  active: Array<RunSummary>;
  /** Places the foreman can still fill; none while it starts nothing. */
  free: number;
  /** How much work starts by itself. */
  queued: number;
  /** In the order the foreman would take them. */
  held: Array<HeldTask>;
};

export function isHeld(item: WorkItem): item is HeldTask {
  return item.state === WorkState.ON_HOLD && item.taskId !== null && isOnHold(item.reason);
}

/** What the foreman does and what it has before it. The server settles what waits and what is on hold. */
export function foremanWork(
  { activeRunIds, enabled, limits }: Factory,
  { runs, work }: { runs: ReadonlyArray<RunSummary>; work: ReadonlyArray<WorkItem> }
): ForemanWork {
  const activeIds = new Set(activeRunIds);
  return {
    active: runs
      .filter((run) => activeIds.has(run.id))
      .toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
    free: enabled ? Math.max(0, limits.maxRuns - activeRunIds.length) : 0,
    held: work.filter(isHeld),
    queued: work.filter(({ agent, state }) => agent === WorkAgent.FOREMAN && state === WorkState.QUEUED).length
  };
}

/** When the agents were done with a run. One that waits for the user's decision has no end yet, only the step it waits in. */
export function endOf({
  currentStep,
  finishedAt,
  updatedAt
}: Pick<RunSummary, "currentStep" | "finishedAt" | "updatedAt">): string {
  return finishedAt ?? currentStep?.startedAt ?? updatedAt;
}

/** What the agents finished last, with the work that waits for the user's decision. */
export function lastRuns(runs: ReadonlyArray<RunSummary>): Array<RunSummary> {
  return runs
    .filter((run) => !isRunOpen(run.status) || run.status === RunStatus.WAITING_DECISION)
    .toSorted((a, b) => Date.parse(endOf(b)) - Date.parse(endOf(a)))
    .slice(0, LAST_RUNS);
}

/** `null` for recurring work, nothing for a task that has been removed since. */
export function priorityOf({ flow, taskId }: RunSummary, tasks: ReadonlyArray<Task>): TaskPriority | null | undefined {
  return isRoutine(flow) ? null : tasks.find((task) => task.id === taskId)?.priority;
}

/** Changes of the project the user can decide about or merge now. */
function changesToDecide(projectId: string, runs: ReadonlyArray<RunSummary>): Array<RunSummary> {
  const ours = runs.filter(
    ({ flow, projectId: id, status }) =>
      id === projectId && makesChange(flow) && (status === RunStatus.WAITING_DECISION || status === RunStatus.PUBLISHED)
  );
  const goingOn = new Set(working(ours));
  return ours.filter((run) => !goingOn.has(run));
}

/** What the sentence and the button of a task on hold need besides its reason. */
export type HoldFacts = {
  /** Changes that fill the limit and can be decided now; none when they are all still on their way. */
  changes: Array<RunSummary>;
  /** The line that does not serve the task, when it is known. */
  line: LineKind | null;
  /** The line is on, but its level only lets it report. */
  isReportOnly: boolean;
};

/** Where the facts come from. */
export type Known = { projects: ReadonlyArray<Project>; runs: ReadonlyArray<RunSummary>; tasks: ReadonlyArray<Task> };

export function holdFacts({ projectId, reason, taskId }: HeldTask, { projects, runs, tasks }: Known): HoldFacts {
  const line = reason === HoldReason.LINE_OFF ? (tasks.find((task) => task.id === taskId)?.line ?? null) : null;
  const lines = projects.find(({ id }) => id === projectId)?.lines;
  return {
    changes: reason === HoldReason.REVIEWS ? changesToDecide(projectId, runs) : [],
    isReportOnly: line !== null && lines?.[line].enabled === true,
    line
  };
}
