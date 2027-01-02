import { CheckKind } from "@szumworks/shared/check-kind";
import { LineKind } from "@szumworks/shared/project";
import i18next from "i18next";
import { z } from "zod";

export const TaskState = {
  BLOCKED: "blocked",
  DOING: "doing",
  DONE: "done",
  IDEA: "idea",
  READY: "ready",
  REVIEW: "review"
} as const;

export type TaskState = (typeof TaskState)[keyof typeof TaskState];

/** The columns of the board, in the order a task travels through them. Biome sorts the keys above. */
export const TASK_STATES: ReadonlyArray<TaskState> = [
  TaskState.IDEA,
  TaskState.READY,
  TaskState.DOING,
  TaskState.REVIEW,
  TaskState.BLOCKED,
  TaskState.DONE
];

export const TaskPriority = {
  HIGH: "high",
  LOW: "low",
  MEDIUM: "medium"
} as const;

export type TaskPriority = (typeof TaskPriority)[keyof typeof TaskPriority];

/** Work on these states starts from the criteria, so a task cannot be there without one. */
const NEEDS_CRITERIA = new Set<TaskState>([TaskState.READY, TaskState.DOING, TaskState.REVIEW]);

export function missingCriteria({ state, criteria }: { state: TaskState; criteria: Array<string> }): boolean {
  return NEEDS_CRITERIA.has(state) && criteria.length === 0;
}

/** One criterion per line; list markers typed out of habit are not part of it. */
export function criteriaFrom(text: string): Array<string> {
  return text
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*]\s+(?:\[[ x]?\]\s*)?)?/i, "").trim())
    .filter(Boolean);
}

export const TaskInputSchema = z.strictObject({
  criteria: z.array(
    z
      .string()
      .trim()
      .min(1, { error: () => i18next.t("validation:emptyCriterion") })
  ),
  description: z.string().trim(),
  line: z.enum(LineKind),
  /** Never sent to GitHub. */
  localOnly: z.boolean(),
  /** The developer who does the task, or `null` for the one responsible for its module. */
  memberId: z.string().min(1).nullable(),
  /** Empty means the whole project. */
  modulePaths: z.array(z.string().min(1)),
  priority: z.enum(TaskPriority),
  projectId: z.string().min(1, { error: () => i18next.t("validation:chooseProject") }),
  state: z.enum(TaskState),
  title: z
    .string()
    .trim()
    .min(1, { error: () => i18next.t("validation:title") })
});

export type TaskInput = z.infer<typeof TaskInputSchema>;

export const TaskSchema = TaskInputSchema.extend({
  /** The check that opened the task, if one did. */
  checkKind: z.enum(CheckKind).nullable(),
  createdAt: z.iso.datetime(),
  id: z.string(),
  updatedAt: z.iso.datetime()
});

export type Task = z.infer<typeof TaskSchema>;

export const TaskListSchema = z.array(TaskSchema);
