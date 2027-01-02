import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";

/** Waits for its turn, also when the user started it. */
export function isCheckQueued({ running, runningSince }: Pick<Check, "running" | "runningSince">): boolean {
  return running && runningSince === null;
}

export function isCheckWorking({ runningSince }: Pick<Check, "runningSince">): boolean {
  return runningSince !== null;
}

type Planned = Check & { nextRunAt: string };

/** What the guard will check by itself, the earliest first. What already waits or runs is not planned. */
export function plannedChecks(
  projects: ReadonlyArray<Pick<Project, "enabled" | "id">>,
  checks: ReadonlyArray<Check>
): Array<Planned> {
  const enabledIds = new Set(projects.filter((project) => project.enabled).map((project) => project.id));
  return checks
    .filter(
      (check): check is Planned =>
        check.enabled && !check.running && check.nextRunAt !== null && enabledIds.has(check.projectId)
    )
    .toSorted((a, b) => Date.parse(a.nextRunAt) - Date.parse(b.nextRunAt));
}
