import type { Check } from "@szumworks/shared/schemas/check";
import { CheckOutcome } from "@szumworks/shared/types/check";

export const ScheduleMark = { PROBLEM: "problem", RUNNING: "running", UNKNOWN: "unknown" } as const;

export type ScheduleMark = (typeof ScheduleMark)[keyof typeof ScheduleMark];

/** What the schedule tab says about the checks: one that runs and not only waits for its turn, else the worst result among those that are on. */
export function scheduleMark(checks: Array<Check>): ScheduleMark | null {
  if (checks.some((check) => check.runningSince !== null)) return ScheduleMark.RUNNING;
  const outcomes = checks.filter((check) => check.enabled).map((check) => check.outcome);
  if (outcomes.includes(CheckOutcome.PROBLEM)) return ScheduleMark.PROBLEM;
  return outcomes.includes(CheckOutcome.UNKNOWN) ? ScheduleMark.UNKNOWN : null;
}
