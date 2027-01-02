import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { removeProject } from "../api/projects";
import { projectsFolderQueryOptions, projectsQueryOptions } from "../api/query-options";

export function useRemoveProject(projectId: string, { onRemoved }: { onRemoved(): Promise<void> }) {
  return useMutation({
    mutationFn: () => unwrap(removeProject(projectId)),
    onSuccess() {
      /** Only marked: asking again while this page is still up would ask for a removed project. */
      void queryClient.invalidateQueries({ queryKey: projectsQueryOptions().queryKey, refetchType: "none" });
      void queryClient.invalidateQueries({ queryKey: projectsFolderQueryOptions().queryKey });
      return onRemoved();
    }
  });
}
