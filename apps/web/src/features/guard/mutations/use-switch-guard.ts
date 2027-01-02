import { toast } from "@szum-tech/design-system";
import { useMutation } from "@tanstack/react-query";
import { checksQueryOptions } from "~/features/schedule";
import { queryClient, unwrap } from "~/lib/query-client";
import { setGuard } from "../api/guard";

/** Switches all checks of a project; their frequencies stay as they are. */
export function useSwitchGuard() {
  return useMutation({
    mutationFn: ({ enabled, projectId }: { enabled: boolean; projectId: string }) =>
      unwrap(setGuard(projectId, enabled)),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: checksQueryOptions().queryKey })
  });
}
