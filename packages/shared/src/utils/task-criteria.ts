import type { TaskInput } from "@szumworks/shared/schemas/task";
import { TaskKind, TaskState } from "@szumworks/shared/types/task";

/** Work on these states starts from the criteria, so a task cannot be there without one. */
const NEEDS_CRITERIA = new Set<TaskState>([TaskState.READY, TaskState.DOING, TaskState.REVIEW]);

/** The criteria of a feature come out of its specification, so it starts without them. */
export function missingCriteria({ criteria, kind, state }: Pick<TaskInput, "criteria" | "kind" | "state">): boolean {
  return kind !== TaskKind.FEATURE && NEEDS_CRITERIA.has(state) && criteria.length === 0;
}

/** One criterion per line; list markers typed out of habit are not part of it. */
export function criteriaFrom(text: string): Array<string> {
  return text
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*]\s+(?:\[[ x]?\]\s*)?)?/i, "").trim())
    .filter(Boolean);
}
