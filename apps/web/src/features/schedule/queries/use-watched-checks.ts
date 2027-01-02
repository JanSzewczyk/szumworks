import type { Check } from "@szumworks/shared/schemas/check";
import { useSuspenseQuery } from "@tanstack/react-query";
import { REFRESH_MS } from "~/lib/query-client";
import { checksQueryOptions } from "../api/query-options";

const CHECK_RUNNING_MS = 3000;

/** Asks more often while a check runs. */
export function useWatchedChecks(): Array<Check> {
  return useSuspenseQuery({
    ...checksQueryOptions(),
    refetchInterval: (query) => (query.state.data?.some((check) => check.running) ? CHECK_RUNNING_MS : REFRESH_MS),
    refetchOnWindowFocus: true
  }).data;
}
