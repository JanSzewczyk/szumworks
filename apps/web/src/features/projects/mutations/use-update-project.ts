import { ProjectInputSchema } from "@szumworks/shared/schemas/project";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { getProject, updateProject } from "../api/projects";
import { projectsQueryOptions } from "../api/query-options";
import type { ProjectChange } from "../schemas/project-form-values";

/**
 * The server replaces the whole project, so an edit of one part is applied to the project as it is now, not as this
 * page last saw it: otherwise it would write back whatever was changed meanwhile.
 */
export function useUpdateProject(projectId: string, { onSaved }: { onSaved(): void }) {
  return useMutation({
    mutationFn: async (change: ProjectChange) => {
      const { project } = await unwrap(getProject(projectId));
      return unwrap(updateProject(projectId, change(ProjectInputSchema.parse(project))));
    },
    onSuccess() {
      onSaved();
      /** The list's key also covers this project's details. */
      return queryClient.invalidateQueries({ queryKey: projectsQueryOptions().queryKey });
    }
  });
}
