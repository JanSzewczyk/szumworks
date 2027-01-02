import { toast } from "@szum-tech/design-system";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { queryClient, unwrap } from "~/lib/query-client";
import { templatesQueryOptions } from "../api/query-options";
import { removeTemplate } from "../api/team";

export function useRemoveAgent(id: string, { onRemoved }: { onRemoved(): Promise<void> }) {
  const { t } = useTranslation("team");

  return useMutation({
    mutationFn: () => unwrap(removeTemplate(id)),
    /** A project may have taken the agent since the page was opened, or someone has removed it. */
    onError: () => queryClient.invalidateQueries({ queryKey: templatesQueryOptions().queryKey }),
    onSuccess() {
      toast.success(t("removeAgent.done"));
      /** Only marked: asking again while this page is still up would not find the agent. */
      void queryClient.invalidateQueries({ queryKey: templatesQueryOptions().queryKey, refetchType: "none" });
      return onRemoved();
    }
  });
}
