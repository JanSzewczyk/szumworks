import type { ProjectDetails } from "@szumworks/shared/schemas/project";
import { GateStatus } from "@szumworks/shared/types/project";
import { useSuspenseQuery } from "@tanstack/react-query";
import { projectQueryOptions } from "../api/query-options";

const GATE_RUNNING_MS = 1500;

export function useProject(id: string): ProjectDetails {
  return useSuspenseQuery(projectQueryOptions(id)).data;
}

/** Follows the project while its gate runs. */
export function useWatchedProject(id: string): ProjectDetails {
  return useSuspenseQuery({
    ...projectQueryOptions(id),
    refetchInterval: (query) => (query.state.data?.latestRun?.status === GateStatus.RUNNING ? GATE_RUNNING_MS : false),
    refetchOnWindowFocus: true
  }).data;
}
