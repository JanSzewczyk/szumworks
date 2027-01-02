import type { EditedFlow } from "@szumworks/shared/schemas/flow";
import { useSuspenseQuery } from "@tanstack/react-query";
import { flowsQueryOptions } from "../api/query-options";

export function useFlows(): Array<EditedFlow> {
  return useSuspenseQuery(flowsQueryOptions()).data;
}
