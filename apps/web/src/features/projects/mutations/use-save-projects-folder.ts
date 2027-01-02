import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { saveProjectsFolder } from "../api/folders";
import { projectsFolderQueryOptions } from "../api/query-options";

export function useSaveProjectsFolder() {
  return useMutation({
    mutationFn: (path: string) => unwrap(saveProjectsFolder(path)),
    onSuccess(folder) {
      queryClient.setQueryData(projectsFolderQueryOptions().queryKey, folder);
    }
  });
}
