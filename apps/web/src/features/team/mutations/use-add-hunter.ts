import { toast } from "@szum-tech/design-system";
import { useMutation } from "@tanstack/react-query";
import { routinesQueryOptions } from "~/features/factory";
import { queryClient, unwrap } from "~/lib/query-client";
import { teamQueryOptions } from "../api/query-options";
import { addHunter } from "../api/team";

export function useAddHunter(projectId: string) {
  return useMutation({
    mutationFn: () => unwrap(addHunter(projectId)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: teamQueryOptions(projectId).queryKey }),
        queryClient.invalidateQueries({ queryKey: routinesQueryOptions().queryKey })
      ])
  });
}
