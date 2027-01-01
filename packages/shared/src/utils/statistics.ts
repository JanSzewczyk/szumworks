import type { Share } from "@szumworks/shared/schemas/statistics";

/** From 0 to 1, or `null` without a single run. */
export function rateOf({ hits, runs }: Share): number | null {
  return runs.length === 0 ? null : hits.length / runs.length;
}
