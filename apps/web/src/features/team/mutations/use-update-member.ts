import type { Member, MemberInput } from "@szumworks/shared/schemas/team";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { teamQueryOptions } from "../api/query-options";
import { updateMember } from "../api/team";

type Options = {
  memberId: string;
  projectId: string;
  onSaved(member: Member): void;
};

export function useUpdateMember({ memberId, projectId, onSaved }: Options) {
  return useMutation({
    mutationFn: (input: MemberInput) => unwrap(updateMember(memberId, input)),
    onSuccess(saved) {
      onSaved(saved);
      return queryClient.invalidateQueries({ queryKey: teamQueryOptions(projectId).queryKey });
    }
  });
}
