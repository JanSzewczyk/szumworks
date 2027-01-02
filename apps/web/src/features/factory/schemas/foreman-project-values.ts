import { ServiceSchema } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import { type Routine, type RoutineSettings, RoutineSettingsSchema } from "@szumworks/shared/schemas/routine";
import { LineKind } from "@szumworks/shared/types/project";
import { RoutineKind } from "@szumworks/shared/types/routine";
import { z } from "zod";

/** What the foreman does in one project: its lines and its recurring work. */
export const ForemanProjectSchema = z.object({
  lines: ServiceSchema.shape.lines,
  routines: z.record(z.enum(RoutineKind), RoutineSettingsSchema)
});

export type ForemanProjectValues = z.infer<typeof ForemanProjectSchema>;

/** What one request saves. */
export type ForemanSave =
  { key: "lines"; lines: Partial<ForemanProjectValues["lines"]> } | { key: RoutineKind; settings: RoutineSettings };

export function lineSwitches({ lines }: Pick<Project, "lines">): ForemanProjectValues["lines"] {
  return {
    [LineKind.DISCOVERY]: lines.discovery.enabled,
    [LineKind.FEATURES]: lines.features.enabled,
    [LineKind.MAINTENANCE]: lines.maintenance.enabled
  };
}

/** `routines` are those of the project; the server lists every kind. */
export function toForemanProjectValues(
  project: Pick<Project, "lines">,
  routines: ReadonlyArray<Routine>
): ForemanProjectValues {
  return {
    lines: lineSwitches(project),
    routines: Object.fromEntries(
      routines.map(({ enabled, intervalDays, kind, memberId }) => [kind, { enabled, intervalDays, memberId }])
    ) as ForemanProjectValues["routines"]
  };
}
