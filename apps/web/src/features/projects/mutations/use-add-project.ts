import { toast } from "@szum-tech/design-system";
import type { Project, ProjectInput } from "@szumworks/shared/schemas/project";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { createProject, startGateRun } from "../api/projects";
import { projectsFolderQueryOptions, projectsQueryOptions } from "../api/query-options";

/** Saves, then starts the trial run; the project page shows its progress. */
export function useAddProject({ onAdded }: { onAdded(project: Project): Promise<void> }) {
  return useMutation({
    async mutationFn(input: ProjectInput) {
      const project = await unwrap(createProject(input));
      const [gateError] = await startGateRun(project.id);
      if (gateError) toast.error(gateError.message);
      return project;
    },
    onSuccess(project) {
      void queryClient.invalidateQueries({ queryKey: projectsQueryOptions().queryKey, refetchType: "none" });
      void queryClient.invalidateQueries({ queryKey: projectsFolderQueryOptions().queryKey });
      return onAdded(project);
    }
  });
}
