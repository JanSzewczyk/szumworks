import { type Check, type CheckSettings, CheckSettingsSchema } from "@szumworks/shared/schemas/check";
import { CheckKind } from "@szumworks/shared/types/check";
import { z } from "zod";

/** What the guard checks in one project, and how often. */
export const GuardProjectSchema = z.object({ checks: z.record(z.enum(CheckKind), CheckSettingsSchema) });

export type GuardProjectValues = z.infer<typeof GuardProjectSchema>;

/** What one request saves. */
export type GuardSave = { key: CheckKind; settings: CheckSettings };

/** `checks` are those of the project; the server lists every kind, also in a project where none was ever set. */
export function toGuardProjectValues(checks: ReadonlyArray<Check>): GuardProjectValues {
  return {
    checks: Object.fromEntries(
      checks.map(({ enabled, intervalMinutes, kind }) => [kind, { enabled, intervalMinutes }])
    ) as GuardProjectValues["checks"]
  };
}
