import { RoutineKind } from "@szumworks/shared/types/routine";
import i18next from "i18next";
import { z } from "zod";

export const RoutineSettingsSchema = z.strictObject({
  enabled: z.boolean(),
  intervalDays: z
    .number()
    .int()
    .min(1, { error: () => i18next.t("validation:routineInterval") })
    .max(366, { error: () => i18next.t("validation:routineInterval") }),
  /** `null` leaves the choice to the team's roles. */
  memberId: z.string().nullable()
});

export type RoutineSettings = z.infer<typeof RoutineSettingsSchema>;

export const RoutineSchema = RoutineSettingsSchema.extend({
  kind: z.enum(RoutineKind),
  lastRunAt: z.iso.datetime().nullable(),
  /** Why it could not start the last time, or nothing. */
  message: z.string(),
  nextRunAt: z.iso.datetime().nullable(),
  projectId: z.string(),
  /** The latest run, which holds the result. */
  runId: z.string().nullable()
});

export type Routine = z.infer<typeof RoutineSchema>;

export const RoutineListSchema = z.array(RoutineSchema);
