import type { ActivityOverview } from "@szumworks/shared/schemas/activity";
import { useSuspenseQuery } from "@tanstack/react-query";
import * as React from "react";

import { queryClient, REFRESH_MS } from "~/lib/query-client";
import { activityQueryOptions, projectsQueryOptions } from "../api/query-options";

const GATE_RUNNING_MS = 2000;

/** Follows the activity, closely while any gate runs. A gate that starts or ends also reads the statuses again. */
export function useActivity(): ActivityOverview {
  const { data } = useSuspenseQuery({
    ...activityQueryOptions(),
    refetchInterval: (query) =>
      query.state.data?.projects.some((project) => project.gateStartedAt) ? GATE_RUNNING_MS : REFRESH_MS,
    refetchOnWindowFocus: true
  });

  const running = data.projects.flatMap((project) => (project.gateStartedAt ? [project.projectId] : [])).join();
  const before = React.useRef(running);
  React.useEffect(() => {
    if (before.current === running) return;
    before.current = running;
    void queryClient.invalidateQueries({ exact: true, queryKey: projectsQueryOptions().queryKey });
  }, [running]);

  return data;
}
