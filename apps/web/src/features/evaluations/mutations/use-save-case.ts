import type { CaseInput } from "@szumworks/shared/schemas/evaluation";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { saveCase } from "../api/evaluations";
import { caseDraftQueryOptions, evaluationsQueryOptions } from "../api/query-options";

export function useSaveCase(runId: string, { onSaved }: { onSaved(): void }) {
  return useMutation({
    mutationFn: (input: CaseInput) => unwrap(saveCase(input)),
    onSuccess() {
      onSaved();
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: evaluationsQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: caseDraftQueryOptions(runId).queryKey })
      ]);
    }
  });
}
