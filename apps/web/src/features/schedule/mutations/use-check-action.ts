import { toast } from "@szum-tech/design-system";
import type { Check, CheckSettings } from "@szumworks/shared/schemas/check";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { configureCheck, runCheck } from "../api/checks";
import { checksQueryOptions } from "../api/query-options";

type CheckAction = { check: Check } & ({ type: "configure"; settings: CheckSettings } | { type: "run" });

export function useCheckAction() {
  const { queryKey } = checksQueryOptions();

  return useMutation({
    mutationFn: ({ check: { projectId, kind }, ...action }: CheckAction) =>
      unwrap(action.type === "run" ? runCheck(projectId, kind) : configureCheck(projectId, kind, action.settings)),
    onError: (error) => toast.error(error.message),
    /** Every save sends all settings, so the next one has to start from what was just chosen. */
    async onMutate(action) {
      if (action.type !== "configure") return;
      const { projectId, kind } = action.check;
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, (checks) =>
        checks?.map((check) =>
          check.projectId === projectId && check.kind === kind ? { ...check, ...action.settings } : check
        )
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey })
  });
}
