import { CheckKind, CheckOutcome } from "@szumworks/shared/types/check";
import i18next from "i18next";
import { z } from "zod";

export const CheckSettingsSchema = z.strictObject({
  enabled: z.boolean(),
  intervalMinutes: z
    .number()
    .int()
    .min(15, { error: () => i18next.t("validation:checkInterval") })
});

export type CheckSettings = z.infer<typeof CheckSettingsSchema>;

export const GuardInputSchema = z.strictObject({ enabled: z.boolean() });

export const CheckSchema = CheckSettingsSchema.extend({
  kind: z.enum(CheckKind),
  lastRunAt: z.iso.datetime().nullable(),
  /** Why the last run could not check, or what it found. */
  message: z.string(),
  nextRunAt: z.iso.datetime().nullable(),
  outcome: z.enum(CheckOutcome).nullable(),
  projectId: z.string(),
  /** Queued or running. */
  running: z.boolean(),
  /** When the run under way started; `null` while it only waits in the queue. */
  runningSince: z.iso.datetime().nullable(),
  /** The open task this check keeps up to date. */
  taskId: z.string().nullable()
});

export type Check = z.infer<typeof CheckSchema>;

export const CheckListSchema = z.array(CheckSchema);
