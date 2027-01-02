import { toast } from "@szum-tech/design-system";
import type { Member } from "@szumworks/shared/schemas/team";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { teamQueryOptions } from "../api/query-options";
import { restoreVersion } from "../api/team";

type Options = {
  memberId: string;
  projectId: string;
  onRestored(member: Member): void;
};

export function useRestoreVersion({ memberId, projectId, onRestored }: Options) {
  return useMutation({
    mutationFn: (version: number) => unwrap(restoreVersion(memberId, version)),
    onError: (error) => toast.error(error.message),
    onSuccess(saved) {
      onRestored(saved);
      return queryClient.invalidateQueries({ queryKey: teamQueryOptions(projectId).queryKey });
    }
  });
}
