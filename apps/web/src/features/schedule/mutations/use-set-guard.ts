import { toast } from "@szum-tech/design-system";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { setGuard } from "../api/checks";
import { checksQueryOptions } from "../api/query-options";

export function useSetGuard(projectId: string) {
  return useMutation({
    mutationFn: (enabled: boolean) => unwrap(setGuard(projectId, enabled)),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: checksQueryOptions().queryKey })
  });
}
