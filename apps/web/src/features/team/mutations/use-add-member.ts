import type { MemberInput } from "@szumworks/shared/schemas/team";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { teamQueryOptions } from "../api/query-options";
import { createMember } from "../api/team";

export function useAddMember(projectId: string, { onAdded }: { onAdded(): Promise<void> }) {
  return useMutation({
    mutationFn: (input: MemberInput) => unwrap(createMember(projectId, input)),
    onSuccess() {
      void queryClient.invalidateQueries({ queryKey: teamQueryOptions(projectId).queryKey, refetchType: "none" });
      return onAdded();
    }
  });
}
