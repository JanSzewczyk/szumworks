import { CHECK_PRIORITIES } from "@szumworks/shared/constants/check";
import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import { CheckOutcome } from "@szumworks/shared/types/check";
import { TaskPriority } from "@szumworks/shared/types/task";

const RANK: Record<TaskPriority, number> = { [TaskPriority.HIGH]: 0, [TaskPriority.MEDIUM]: 1, [TaskPriority.LOW]: 2 };

/** What came of the enabled checks of one project. */
export type GuardedProject = {
  id: string;
  name: string;
  enabled: number;
  total: number;
  lastRunAt: string | null;
  problems: number;
  /** The worst one; `null` while nothing has run. */
  outcome: CheckOutcome | null;
};

export type FoundProblem = { check: Check; projectName: string };

/** Why no project is guarded. */
export type Idle = "checks-off" | "no-projects" | "projects-off";

export type GuardOverview = {
  /** In the order of the project list. */
  guarded: Array<GuardedProject>;
  idle: Idle | null;
  /** The most important first. */
  problems: Array<FoundProblem>;
  queued: number;
  running: number;
  nextRunAt: string | null;
};

const WORST = [CheckOutcome.PROBLEM, CheckOutcome.UNKNOWN, CheckOutcome.OK] as const;

function sorted(times: Array<string | null>): Array<string> {
  return times.filter((time) => time !== null).toSorted((a, b) => Date.parse(a) - Date.parse(b));
}

function idleReason(projects: Array<Project>, checks: Array<Check>): Idle {
  if (projects.length === 0) return "no-projects";
  return checks.some((check) => check.enabled) ? "projects-off" : "checks-off";
}

/** A check that is off, or whose project is, says nothing: what it found may be long gone. */
export function guardOverview(projects: Array<Project>, checks: Array<Check>): GuardOverview {
  const watched = projects
    .filter((project) => project.enabled)
    .map(({ id, name }) => {
      const own = checks.filter((check) => check.projectId === id);
      return { id, name, on: own.filter((check) => check.enabled), total: own.length };
    })
    .filter(({ on }) => on.length > 0);
  const on = watched.flatMap((project) => project.on);

  return {
    guarded: watched.map((project) => ({
      enabled: project.on.length,
      id: project.id,
      lastRunAt: sorted(project.on.map((check) => check.lastRunAt)).at(-1) ?? null,
      name: project.name,
      outcome: WORST.find((outcome) => project.on.some((check) => check.outcome === outcome)) ?? null,
      problems: project.on.filter((check) => check.outcome === CheckOutcome.PROBLEM).length,
      total: project.total
    })),
    idle: watched.length === 0 ? idleReason(projects, checks) : null,
    nextRunAt: sorted(on.filter((check) => !check.running).map((check) => check.nextRunAt))[0] ?? null,
    problems: watched
      .flatMap((project) =>
        project.on
          .filter((check) => check.outcome === CheckOutcome.PROBLEM)
          .map((check) => ({ check, projectName: project.name }))
      )
      .toSorted((a, b) => RANK[CHECK_PRIORITIES[a.check.kind]] - RANK[CHECK_PRIORITIES[b.check.kind]]),
    /** Also those started by hand: they take a place in the same queue. */
    queued: checks.filter((check) => check.running && check.runningSince === null).length,
    running: checks.filter((check) => check.running && check.runningSince !== null).length
  };
}
