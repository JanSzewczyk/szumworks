import { toast } from "@szum-tech/design-system";
import type { Template, TemplateInput } from "@szumworks/shared/schemas/team";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { queryClient, unwrap } from "~/lib/query-client";
import { templatesQueryOptions } from "../api/query-options";
import { createTemplate } from "../api/team";

/** Takes the agents there are now, to tell which one is the new one, and gives its id. */
export function useAddAgent(agents: Array<Template>) {
  const { t } = useTranslation("team");

  return useMutation({
    async mutationFn(input: TemplateInput): Promise<string | null> {
      const saved = await unwrap(createTemplate(input));
      return saved.find(({ id }) => !agents.some((agent) => agent.id === id))?.id ?? null;
    },
    /** Waited for: the new row is there when the dialog closes. */
    async onSuccess() {
      await queryClient.invalidateQueries({ queryKey: templatesQueryOptions().queryKey });
      toast.success(t("templateCreated"));
    }
  });
}
