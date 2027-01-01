import { RunStatus } from "@szumworks/shared/types/run";

const FINISHED = new Set<RunStatus>([
  RunStatus.MERGED,
  RunStatus.DISCARDED,
  RunStatus.CLOSED,
  RunStatus.PLANNED,
  RunStatus.REPORTED
]);

/** An open run holds its task, its worktree and its branch. */
export function isRunOpen(status: RunStatus): boolean {
  return !FINISHED.has(status);
}
