import { toast } from "@szum-tech/design-system";
import type { Member } from "@szumworks/shared/schemas/team";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { teamQueryOptions, templatesQueryOptions } from "../api/query-options";
import { proposeTeam } from "../api/team";

export function useProposeTeam(projectId: string, { onProposed }: { onProposed(members: Array<Member>): void }) {
  return useMutation({
    mutationFn: () => unwrap(proposeTeam(projectId)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: teamQueryOptions(projectId).queryKey }),
        queryClient.invalidateQueries({ queryKey: templatesQueryOptions().queryKey })
      ]),
    onSuccess: onProposed
  });
}
