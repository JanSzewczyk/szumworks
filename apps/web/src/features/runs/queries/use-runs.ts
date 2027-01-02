import type { RunSummary } from "@szumworks/shared/schemas/run";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import { useSuspenseQuery } from "@tanstack/react-query";
import { REFRESH_MS, type Refresh } from "~/lib/query-client";
import { runsQueryOptions } from "../api/query-options";

const RUN_OPEN_MS = 3000;

/** A list of runs moves on its own while any of them is open. `refresh` sets another pace. */
export function useRuns(projectId?: string, refresh?: Refresh): Array<RunSummary> {
  return useSuspenseQuery({
    ...runsQueryOptions(projectId),
    refetchInterval: (query) => (query.state.data?.some((run) => isRunOpen(run.status)) ? RUN_OPEN_MS : REFRESH_MS),
    refetchOnWindowFocus: true,
    ...refresh
  }).data;
}
