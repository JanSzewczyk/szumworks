import { toast } from "@szum-tech/design-system";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { teamQueryOptions } from "../api/query-options";
import { removeMember } from "../api/team";

type Options = {
  memberId: string;
  projectId: string;
  onRemoved(): Promise<void>;
};

export function useRemoveMember({ memberId, projectId, onRemoved }: Options) {
  return useMutation({
    mutationFn: () => unwrap(removeMember(memberId)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      /** Only marked: asking again while this page is still up would not find the member. */
      void queryClient.invalidateQueries({ queryKey: teamQueryOptions(projectId).queryKey, refetchType: "none" });
      return onRemoved();
    }
  });
}
