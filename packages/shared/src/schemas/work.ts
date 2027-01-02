import { CheckKind } from "@szumworks/shared/types/check";
import { HoldReason } from "@szumworks/shared/types/factory";
import { RunStepKind } from "@szumworks/shared/types/flow";
import { RunStatus } from "@szumworks/shared/types/run";
import { TaskPriority } from "@szumworks/shared/types/task";
import { WorkAgent, WorkKind, WorkState } from "@szumworks/shared/types/work";
import { z } from "zod";

/** One thing a built-in agent does, will do or cannot do yet. */
export const WorkItemSchema = z.object({
  agent: z.enum(WorkAgent),
  /** Which check it is, and `null` for the foreman's work. */
  checkKind: z.enum(CheckKind).nullable(),
  /** What the last refusal said, or nothing. */
  detail: z.string(),
  /** Put in its place by the user. Work on hold keeps its place, planned work has none. */
  isPinned: z.boolean(),
  /** `run:<id>` once a run exists, otherwise `task:<id>`, `routine:<projectId>:<kind>` or `check:<projectId>:<kind>`. */
  key: z.string(),
  kind: z.enum(WorkKind),
  /** The hour of planned work. */
  plannedAt: z.iso.datetime().nullable(),
  /** `null` for recurring work, and for a run whose task is gone. */
  priority: z.enum(TaskPriority).nullable(),
  projectId: z.string(),
  /** Why it does not start now, when that is known. */
  reason: z.enum(HoldReason).nullable(),
  /** Set once the foreman's work has begun, also while its run waits for room again. */
  runId: z.string().nullable(),
  runStatus: z.enum(RunStatus).nullable(),
  /** Of the current step of a run, or of the check; `null` for what does not work. */
  startedAt: z.iso.datetime().nullable(),
  state: z.enum(WorkState),
  step: z.enum(RunStepKind).nullable(),
  /** The task it is about: of a check, the open one it keeps up to date. */
  taskId: z.string().nullable(),
  title: z.string()
});

export type WorkItem = z.infer<typeof WorkItemSchema>;

/** In the order of the table: working, queued, on hold, planned. */
export const WorkListSchema = z.array(WorkItemSchema);

/** The keys of the work that goes first, from the top. An empty list restores the automatic order. */
export const WorkOrderSchema = z.strictObject({ keys: z.array(z.string()) });

export type WorkOrder = z.infer<typeof WorkOrderSchema>;
