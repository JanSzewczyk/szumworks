import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import { useSuspenseQuery } from "@tanstack/react-query";
import { catalogQueryOptions } from "../api/query-options";

export function useAgentCatalog(): AgentCatalog {
  return useSuspenseQuery(catalogQueryOptions()).data;
}
