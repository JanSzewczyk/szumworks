import type { Run } from "@szumworks/shared/schemas/run";
import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { getRun, getRunDiff, listRuns, TRIAL_RUNS } from "./runs";

/** The key of every list starts with that of the whole one, so invalidating it reaches them all. */
export function runsQueryOptions(projectId?: string) {
  return queryOptions({
    queryFn: () => unwrap(listRuns(projectId)),
    queryKey: projectId === undefined ? ["runs"] : ["runs", { projectId }]
  });
}

export function runQueryOptions(id: string) {
  return queryOptions({ queryFn: () => unwrap(getRun(id)), queryKey: ["runs", id] });
}

/** The run of a trial of an evaluation. */
export function trialRunQueryOptions(id: string) {
  return queryOptions({ queryFn: () => unwrap(getRun(id, TRIAL_RUNS)), queryKey: ["trial-runs", id] });
}

/** Keyed by the commit: every step that saves its work makes a new diff. */
export function runDiffQueryOptions({ id, headCommit }: Run, isTrial = false) {
  return queryOptions({
    meta: { isExtra: true },
    queryFn: () => unwrap(getRunDiff(id, isTrial ? TRIAL_RUNS : undefined)),
    queryKey: ["run-diff", id, headCommit]
  });
}
