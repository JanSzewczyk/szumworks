import type { OutcomeInput } from "@szumworks/shared/schemas/run";
import { useMutation } from "@tanstack/react-query";
import { runQueryOptions } from "~/features/runs";
import { queryClient, unwrap } from "~/lib/query-client";
import { markOutcome } from "../api/statistics";

export function useMarkOutcome(runId: string, { onSaved }: { onSaved(): void }) {
  return useMutation({
    mutationFn: (input: OutcomeInput) => unwrap(markOutcome(runId, input)),
    onSuccess() {
      onSaved();
      return queryClient.invalidateQueries({ queryKey: runQueryOptions(runId).queryKey });
    }
  });
}
