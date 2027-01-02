import type { WorkItem } from "@szumworks/shared/schemas/work";
import { WorkState } from "@szumworks/shared/types/work";

/** A run that waits for room has already started and keeps its place, so only work without one can be moved. */
export function isMovable({ runId, state }: Pick<WorkItem, "runId" | "state">): boolean {
  return state === WorkState.QUEUED && runId === null;
}

/** The places count only the work that can be moved. Everything from the top down to the new place is fixed there. */
export function moveWork(work: Array<WorkItem>, from: number, to: number): Array<WorkItem> {
  const queue = work.filter(isMovable);
  queue.splice(to, 0, ...queue.splice(from, 1));
  const moved = queue.map((item, place) => (place <= to ? { ...item, isPinned: true } : item)).values();
  return work.map((item) => (isMovable(item) ? (moved.next().value ?? item) : item));
}

/** Of one piece of work, or of all. Where it goes then only the server knows, so until it answers nothing moves. */
export function unpinWork(work: Array<WorkItem>, key?: string): Array<WorkItem> {
  return work.map((item) => (key === undefined || item.key === key ? { ...item, isPinned: false } : item));
}

/** What the server has to save. Work on hold is part of it, or it would lose its place. */
export function orderKeys(work: Array<WorkItem>): Array<string> {
  return work.filter((item) => item.isPinned).map((item) => item.key);
}
