import type { GateRunSummary } from "@szumworks/shared/schemas/project";
import { useSuspenseQuery } from "@tanstack/react-query";
import { gateRunsQueryOptions } from "../api/query-options";

export function useGateRuns(projectId: string): Array<GateRunSummary> {
  return useSuspenseQuery({ ...gateRunsQueryOptions(projectId), refetchOnWindowFocus: true }).data;
}
