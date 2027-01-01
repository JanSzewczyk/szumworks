import { toast } from "@szum-tech/design-system";
import type { Result } from "@szumworks/shared/lib/service-error";
import { useMutation } from "@tanstack/react-query";

import { queries, queryClient, unwrap } from "~/api/queries";

/** Runs one of the user's actions on evaluations and cases and shows what the server refused. */
export function useEvaluationAction() {
  return useMutation({
    mutationFn: (request: () => Promise<Result<unknown>>) => unwrap(request()),
    onError: (error) => toast.error(error.message),
    /** A switch of variants changes the team too. */
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.evaluations().queryKey }),
        queryClient.invalidateQueries({ queryKey: ["team"] })
      ])
  });
}
