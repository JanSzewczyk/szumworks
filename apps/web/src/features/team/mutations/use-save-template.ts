import type { Template, TemplateInput } from "@szumworks/shared/schemas/team";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { templatesQueryOptions } from "../api/query-options";
import { createTemplate, updateTemplate } from "../api/team";

/** `null` creates a new one. */
export function useSaveTemplate(template: Template | null, { onSaved }: { onSaved(): Promise<void> }) {
  return useMutation({
    mutationFn: (input: TemplateInput) => unwrap(template ? updateTemplate(template.id, input) : createTemplate(input)),
    onSuccess() {
      void queryClient.invalidateQueries({ queryKey: templatesQueryOptions().queryKey, refetchType: "none" });
      return onSaved();
    }
  });
}
