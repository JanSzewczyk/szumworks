import { ClaudeUsageStatus } from "@szumworks/shared/types/claude-usage";
import { z } from "zod";

const ClaudeLimitSchema = z.object({
  kind: z.string(),
  percent: z.number(),
  resetsAt: z.iso.datetime().nullable(),
  /** The model or surface a scoped limit is for. */
  scope: z.string().nullable(),
  severity: z.string()
});

export type ClaudeLimit = z.infer<typeof ClaudeLimitSchema>;

const ClaudeExtraUsageSchema = z.object({
  currency: z.string(),
  enabled: z.boolean(),
  /** In minor units of the currency, like `used`. `null` when the account has no cap of its own. */
  limit: z.number().nullable(),
  percent: z.number().nullable(),
  used: z.number().nullable()
});

export type ClaudeExtraUsage = z.infer<typeof ClaudeExtraUsageSchema>;

export const ClaudeUsageSchema = z.object({
  /** `null` when the plan has no extra usage. */
  extraUsage: ClaudeExtraUsageSchema.nullable(),
  /** In the order Claude sent them. */
  limits: z.array(ClaudeLimitSchema),
  readAt: z.iso.datetime(),
  status: z.enum(ClaudeUsageStatus)
});

export type ClaudeUsage = z.infer<typeof ClaudeUsageSchema>;
