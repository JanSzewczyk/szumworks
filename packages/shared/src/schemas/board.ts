import { z } from "zod";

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
