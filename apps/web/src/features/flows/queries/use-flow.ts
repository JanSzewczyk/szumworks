import type { EditedFlow } from "@szumworks/shared/schemas/flow";
import { useFlows } from "./use-flows";

/** `undefined` when there is no such flow. */
export function useFlow(flowId: string): EditedFlow | undefined {
  return useFlows().find(({ flow }) => flow === flowId);
}
