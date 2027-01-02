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

export const TaskKind = {
  /** An idea that becomes a specification, a plan and slices before anything is built. */
  FEATURE: "feature",
  /** A part of an approved plan that works by itself and gets its own pull request. Only the engine makes them. */
  SLICE: "slice",
  TASK: "task"
} as const;

export type TaskKind = (typeof TaskKind)[keyof typeof TaskKind];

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

export const TaskInputSchema = z.strictObject({
  criteria: z.array(
    z
      .string()
      .trim()
      .min(1, { error: () => i18next.t("validation:emptyCriterion") })
  ),
  description: z.string().trim(),
  kind: z.enum(TaskKind),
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

/** What the plan says about one module of a slice. */
export const SlicePartSchema = z.object({ brief: z.string(), modulePath: z.string(), taskIds: z.array(z.string()) });

export type SlicePart = z.infer<typeof SlicePartSchema>;

export const TaskSchema = TaskInputSchema.extend({
  /** The check that opened the task, if one did. */
  checkKind: z.enum(CheckKind).nullable(),
  createdAt: z.iso.datetime(),
  /** Slices that have to be merged before this one starts. */
  dependsOn: z.array(z.string()),
  id: z.string(),
  /** The feature a slice belongs to. */
  parentId: z.string().nullable(),
  parts: z.array(SlicePartSchema),
  /** Order of a slice in its feature, from 1. */
  position: z.number().int(),
  updatedAt: z.iso.datetime()
});

export type Task = z.infer<typeof TaskSchema>;

/** What can be saved of a task, without what the server keeps about it. */
export function inputOf(task: Task): TaskInput {
  const { checkKind, createdAt, dependsOn, id, parentId, parts, position, updatedAt, ...input } = task;
  return input;
}

export const TaskListSchema = z.array(TaskSchema);
