import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { foldersQueryOptions } from "../api/query-options";

/** One folder's subfolders. The previous folder stays on screen while the next one is read. */
export function useFolder(path: string | null) {
  return useQuery({
    ...foldersQueryOptions(path ?? "~"),
    enabled: path !== null,
    placeholderData: keepPreviousData,
    refetchOnMount: "always"
  });
}
