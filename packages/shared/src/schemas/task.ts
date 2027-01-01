import { CheckKind } from "@szumworks/shared/types/check";
import { LineKind } from "@szumworks/shared/types/project";
import { TaskKind, TaskPriority, TaskState } from "@szumworks/shared/types/task";
import i18next from "i18next";
import { z } from "zod";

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

export const TaskListSchema = z.array(TaskSchema);
