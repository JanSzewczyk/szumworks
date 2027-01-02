import { toast } from "@szum-tech/design-system";
import type { Check, CheckSettings } from "@szumworks/shared/schemas/check";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { configureCheck, runCheck } from "../api/checks";
import { checksQueryOptions } from "../api/query-options";

type CheckAction = { type: "configure"; settings: CheckSettings } | { type: "run" };

export function useCheckAction({ projectId, kind }: Check) {
  return useMutation({
    mutationFn: (action: CheckAction) =>
      unwrap(action.type === "run" ? runCheck(projectId, kind) : configureCheck(projectId, kind, action.settings)),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: checksQueryOptions().queryKey })
  });
}
