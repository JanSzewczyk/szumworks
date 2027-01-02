import type { TemplateInput } from "@szumworks/shared/schemas/team";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { templatesQueryOptions } from "../api/query-options";
import { createTemplate } from "../api/team";

export function useAddAgent({ onAdded }: { onAdded(): Promise<void> }) {
  return useMutation({
    mutationFn: (input: TemplateInput) => unwrap(createTemplate(input)),
    onSuccess() {
      void queryClient.invalidateQueries({ queryKey: templatesQueryOptions().queryKey, refetchType: "none" });
      return onAdded();
    }
  });
}
