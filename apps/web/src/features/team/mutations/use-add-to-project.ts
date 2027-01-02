import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { teamQueryOptions, templatesQueryOptions } from "../api/query-options";
import { createMember } from "../api/team";
import type { AddToProjectValues } from "../schemas/add-to-project";

/** The agent becomes a member of a project, with nothing set in its own way. */
export function useAddToProject(templateId: string) {
  return useMutation({
    mutationFn: ({ projectId, ...input }: AddToProjectValues) =>
      unwrap(createMember(projectId, { ...input, enabled: true, overrides: {}, templateId })),
    /** Waited for: the new row is there when the dialog closes. */
    onSuccess: (_, { projectId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: teamQueryOptions(projectId).queryKey }),
        queryClient.invalidateQueries({ queryKey: templatesQueryOptions().queryKey })
      ])
  });
}
