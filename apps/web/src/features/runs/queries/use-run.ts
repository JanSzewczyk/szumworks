import type { RunDetails } from "@szumworks/shared/schemas/run";
import { useSuspenseQuery } from "@tanstack/react-query";
import { live, REFRESH_MS } from "~/lib/query-client";
import { runQueryOptions, trialRunQueryOptions } from "../api/query-options";

/** The page also listens to the run; this covers a connection that does not come back. */
export function useRun(id: string): RunDetails {
  return useSuspenseQuery({ ...runQueryOptions(id), ...live(REFRESH_MS) }).data;
}

export function useTrialRun(id: string): RunDetails {
  return useSuspenseQuery({ ...trialRunQueryOptions(id), ...live(REFRESH_MS) }).data;
}
