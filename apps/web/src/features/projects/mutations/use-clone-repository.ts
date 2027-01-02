import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { cloneRepository } from "../api/projects";
import { projectsFolderQueryOptions } from "../api/query-options";

export function useCloneRepository() {
  return useMutation({
    mutationFn: ({ url, targetPath }: { url: string; targetPath: string }) => unwrap(cloneRepository(url, targetPath)),
    /** Also after a failure: the clone may be there while its scan failed. */
    onSettled: () => queryClient.invalidateQueries({ queryKey: projectsFolderQueryOptions().queryKey })
  });
}
