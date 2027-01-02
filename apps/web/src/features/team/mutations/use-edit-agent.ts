import { toast } from "@szum-tech/design-system";
import type { TemplateInput } from "@szumworks/shared/schemas/team";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { queryClient, unwrap } from "~/lib/query-client";
import { templatesQueryOptions } from "../api/query-options";
import { updateTemplate } from "../api/team";

export function useEditAgent(id: string) {
  const { t } = useTranslation("team");
  const edit = useMutation({
    mutationFn: (input: TemplateInput) => unwrap(updateTemplate(id, input)),
    /** Waited for: the members in the projects change too, and the page compares them with the agent. */
    async onSuccess() {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: templatesQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: ["team"] })
      ]);
      toast.success(t("templateSaved"));
    }
  });

  return {
    save: edit.mutateAsync,
    /**
     * For when the form is closed. The agent may be gone, which is asked about only now: the page of an agent that is
     * not there would take the form away with what was typed into it.
     */
    settle(): void {
      if (edit.isError) void queryClient.invalidateQueries({ queryKey: templatesQueryOptions().queryKey });
      edit.reset();
    }
  };
}
