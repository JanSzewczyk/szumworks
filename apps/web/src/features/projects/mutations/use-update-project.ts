import type { Project, ProjectInput } from "@szumworks/shared/schemas/project";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { updateProject } from "../api/projects";
import { projectsQueryOptions } from "../api/query-options";

export function useUpdateProject(projectId: string, { onSaved }: { onSaved(project: Project): void }) {
  return useMutation({
    mutationFn: (input: ProjectInput) => unwrap(updateProject(projectId, input)),
    onSuccess(saved) {
      onSaved(saved);
      /** The list's key also covers this project's details. */
      return queryClient.invalidateQueries({ queryKey: projectsQueryOptions().queryKey });
    }
  });
}
