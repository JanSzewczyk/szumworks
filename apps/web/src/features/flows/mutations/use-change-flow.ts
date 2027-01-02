import type { FlowContent } from "@szumworks/shared/schemas/flow";
import type { RunFlow } from "@szumworks/shared/types/flow";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { restoreFlow, saveFlow } from "../api/flows";
import { flowsQueryOptions } from "../api/query-options";

export type FlowChange = { type: "save"; basedOn: number; content: FlowContent } | { type: "restore"; version: number };

export function useChangeFlow(flow: RunFlow, { onChanged }: { onChanged(change: FlowChange): void }) {
  return useMutation({
    mutationFn: (change: FlowChange) =>
      unwrap(
        change.type === "restore"
          ? restoreFlow(flow, change.version)
          : saveFlow(flow, { basedOn: change.basedOn, content: change.content })
      ),
    onSuccess(_, change) {
      onChanged(change);
      return queryClient.invalidateQueries({ queryKey: flowsQueryOptions().queryKey });
    }
  });
}
