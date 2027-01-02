import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { removeProject } from "../api/projects";
import { projectsFolderQueryOptions, projectsQueryOptions } from "../api/query-options";

type Options = {
  /** The list stays up and has to be read again; the project's own page must not ask for what is gone. */
  listed?: boolean;
  onRemoved?(): Promise<void>;
};

export function useRemoveProject(projectId: string, { listed = false, onRemoved }: Options) {
  return useMutation({
    mutationFn: () => unwrap(removeProject(projectId)),
    onSuccess() {
      /** On the project's page only marked: asking again would ask for a removed project. */
      const refetchType = listed ? "active" : "none";
      void queryClient.invalidateQueries({ queryKey: projectsQueryOptions().queryKey, refetchType });
      void queryClient.invalidateQueries({ queryKey: projectsFolderQueryOptions().queryKey });
      return onRemoved?.();
    }
  });
}
