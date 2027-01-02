import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { type CloneRequest, cloneRepository } from "../api/projects";
import { projectsFolderQueryOptions } from "../api/query-options";

export function useCloneRepository() {
  return useMutation({
    mutationFn: (request: CloneRequest) => unwrap(cloneRepository(request)),
    /** Also after a failure: the clone may be there while its scan failed. */
    onSettled: () => queryClient.invalidateQueries({ queryKey: projectsFolderQueryOptions().queryKey })
  });
}
