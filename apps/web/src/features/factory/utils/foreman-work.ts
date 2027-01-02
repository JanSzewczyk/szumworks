import type { FactoryState, WaitingTask } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { type HeldReason, HoldReason } from "@szumworks/shared/types/factory";
import type { LineKind } from "@szumworks/shared/types/project";
import { RunStatus } from "@szumworks/shared/types/run";
import type { TaskPriority } from "@szumworks/shared/types/task";
import { isOnHold } from "@szumworks/shared/utils/factory";
import { makesChange } from "@szumworks/shared/utils/flow";
import { isRoutine } from "@szumworks/shared/utils/routine";
import { isRunOpen } from "@szumworks/shared/utils/run-status";

import { working } from "~/utils/attention";

const LAST_RUNS = 3;

type Factory = Pick<FactoryState, "activeRunIds" | "enabled" | "limits" | "waiting">;

export type HeldTask = WaitingTask & { reason: HeldReason };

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

function isDue({ enabled, nextRunAt }: Routine, now: Date): boolean {
  return enabled && nextRunAt !== null && Date.parse(nextRunAt) <= now.getTime();
}

/** What the foreman does and what it has before it. */
export function foremanWork(
  { activeRunIds, enabled, limits, waiting }: Factory,
  { routines, runs }: { routines: ReadonlyArray<Routine>; runs: ReadonlyArray<RunSummary> },
  now: Date
): ForemanWork {
  const activeIds = new Set(activeRunIds);
  const held = waiting.filter((task): task is HeldTask => isOnHold(task.reason));
  /** Sent back while there was no room: it has begun, so the foreman does not list it with the tasks. */
  const resuming = runs.filter((run) => run.status === RunStatus.WAITING_SLOT).length;
  return {
    active: runs
      .filter((run) => activeIds.has(run.id))
      .toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
    free: enabled ? Math.max(0, limits.maxRuns - activeRunIds.length) : 0,
    held,
    queued: waiting.length - held.length + resuming + routines.filter((routine) => isDue(routine, now)).length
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

type Known = { projects: ReadonlyArray<Project>; runs: ReadonlyArray<RunSummary>; tasks: ReadonlyArray<Task> };

export function holdFacts({ projectId, reason, taskId }: HeldTask, { projects, runs, tasks }: Known): HoldFacts {
  const line = reason === HoldReason.LINE_OFF ? (tasks.find((task) => task.id === taskId)?.line ?? null) : null;
  const lines = projects.find(({ id }) => id === projectId)?.lines;
  return {
    changes: reason === HoldReason.REVIEWS ? changesToDecide(projectId, runs) : [],
    isReportOnly: line !== null && lines?.[line].enabled === true,
    line
  };
}
