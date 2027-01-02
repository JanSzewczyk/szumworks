import type { ActivityOverview } from "@szumworks/shared/schemas/activity";
import { useSuspenseQuery } from "@tanstack/react-query";

import { REFRESH_MS } from "~/lib/query-client";
import { activityQueryOptions } from "../api/query-options";

const GATE_RUNNING_MS = 2000;

/** Follows the activity, closely while any gate runs. */
export function useActivity(): ActivityOverview {
  return useSuspenseQuery({
    ...activityQueryOptions(),
    refetchInterval: (query) =>
      query.state.data?.projects.some((project) => project.gateStartedAt) ? GATE_RUNNING_MS : REFRESH_MS,
    refetchOnWindowFocus: true
  }).data;
}
