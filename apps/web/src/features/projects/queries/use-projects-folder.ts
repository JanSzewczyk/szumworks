import { useQuery } from "@tanstack/react-query";
import { projectsFolderQueryOptions } from "../api/query-options";

/** The main projects folder and what can be added from it. */
export function useProjectsFolder() {
  return useQuery({ ...projectsFolderQueryOptions(), refetchOnMount: "always" });
}
