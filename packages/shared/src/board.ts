import type { LineKind } from "@szumworks/shared/project";
import type { TaskPriority, TaskState } from "@szumworks/shared/task";
import { z } from "zod";

/** Names of the board's columns and options on GitHub. */
export const BOARD_STATES: Record<TaskState, string> = {
  blocked: "Zablokowane",
  doing: "W toku",
  done: "Zrobione",
  idea: "Pomysły",
  ready: "Gotowe",
  review: "Do przeglądu"
};

export const BOARD_PRIORITIES: Record<TaskPriority, string> = { high: "Wysoki", low: "Niski", medium: "Średni" };

export const BOARD_LINES: Record<LineKind, string> = {
  discovery: "odkrywanie",
  features: "nowe funkcje",
  maintenance: "utrzymanie"
};

export const BoardStatusSchema = z.object({
  connected: z.boolean(),
  /** Why the last synchronization did not finish, or empty. */
  error: z.string(),
  lastSyncAt: z.iso.datetime().nullable(),
  /** Cards created on GitHub that name no known project. */
  unassigned: z.number().int(),
  url: z.string().nullable()
});

export type BoardStatus = z.infer<typeof BoardStatusSchema>;

/** The text the person saw when they asked for an issue. */
export const PublishSchema = z.strictObject({ body: z.string(), title: z.string() });

export const TaskCardSchema = z.object({
  history: z.array(z.object({ at: z.iso.datetime(), text: z.string() })),
  /** Issue's address once the draft became one. */
  issueUrl: z.string().nullable(),
  kind: z.enum(["none", "draft", "issue"]),
  /** What turning the draft into an issue would publish, and where; `null` when that is not possible. */
  publish: z.object({ body: z.string(), repository: z.string(), title: z.string() }).nullable()
});

export type TaskCard = z.infer<typeof TaskCardSchema>;
