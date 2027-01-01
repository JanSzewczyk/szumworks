import { CheckKind } from "@szumworks/shared/check-kind";
import i18next from "i18next";
import { z } from "zod";

export const CheckOutcome = {
  OK: "ok",
  PROBLEM: "problem",
  /** It could not be checked, so nothing is opened or closed. */
  UNKNOWN: "unknown"
} as const;

export type CheckOutcome = (typeof CheckOutcome)[keyof typeof CheckOutcome];

const HOUR = 60;
const DAY = 1440;
const WEEK = 10_080;

/** In minutes, as literals: each one names its text in the page's `schedule` namespace. */
export const CHECK_INTERVALS = [HOUR, 360, DAY, WEEK] as const;

export const DEFAULT_INTERVALS: Record<CheckKind, number> = {
  ci: HOUR,
  dependabot: DAY,
  gate: WEEK,
  names: DAY,
  security: DAY
};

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
  running: z.boolean(),
  /** The open task this check keeps up to date. */
  taskId: z.string().nullable()
});

export type Check = z.infer<typeof CheckSchema>;

export const CheckListSchema = z.array(CheckSchema);
