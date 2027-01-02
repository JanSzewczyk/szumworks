import { toast } from "@szum-tech/design-system";
import type { Check } from "@szumworks/shared/schemas/check";
import { useMutation } from "@tanstack/react-query";
import { workQueryOptions } from "~/features/work";
import { queryClient, unwrap } from "~/lib/query-client";
import { runCheck } from "../api/checks";
import { checksQueryOptions } from "../api/query-options";

export function useRunCheck() {
  return useMutation({
    mutationFn: ({ kind, projectId }: Pick<Check, "kind" | "projectId">) => unwrap(runCheck(projectId, kind)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: checksQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: workQueryOptions().queryKey })
      ])
  });
}
