import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { removeProject } from "../api/projects";
import { projectsQueryOptions } from "../api/query-options";

type Callbacks = {
  onError(error: Error): void;
  onRemoved(): Promise<void>;
};

export function useRemoveProject(projectId: string, { onError, onRemoved }: Callbacks) {
  return useMutation({
    mutationFn: () => unwrap(removeProject(projectId)),
    onError,
    onSuccess() {
      /** Only marked: asking again while this page is still up would ask for a removed project. */
      void queryClient.invalidateQueries({ queryKey: projectsQueryOptions().queryKey, refetchType: "none" });
      return onRemoved();
    }
  });
}
