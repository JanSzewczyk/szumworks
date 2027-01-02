import type { EvaluationInput } from "@szumworks/shared/schemas/evaluation";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { startEvaluation } from "../api/evaluations";
import { evaluationsQueryOptions } from "../api/query-options";

export function useStartEvaluation({ onStarted }: { onStarted(id: string): Promise<void> }) {
  return useMutation({
    mutationFn: (input: EvaluationInput) => unwrap(startEvaluation(input)),
    async onSuccess({ id }) {
      await queryClient.invalidateQueries({ queryKey: evaluationsQueryOptions().queryKey });
      return onStarted(id);
    }
  });
}
