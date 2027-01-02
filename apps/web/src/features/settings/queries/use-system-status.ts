import type { SystemStatus } from "@szumworks/shared/schemas/system-status";
import { useSuspenseQuery } from "@tanstack/react-query";
import { systemStatusQueryOptions } from "../api/query-options";

export function useSystemStatus(): SystemStatus {
  return useSuspenseQuery(systemStatusQueryOptions()).data;
}
