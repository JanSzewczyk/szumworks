import type { NameFinding } from "@szumworks/shared/schemas/agent-catalog";
import { useSuspenseQuery } from "@tanstack/react-query";
import { nameCheckQueryOptions } from "../api/query-options";

export function useNameCheck(): Array<NameFinding> {
  return useSuspenseQuery(nameCheckQueryOptions()).data;
}
