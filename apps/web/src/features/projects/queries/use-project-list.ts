import { useQuery } from "@tanstack/react-query";
import { projectsQueryOptions } from "../api/query-options";

/** For a section that loads on its own, without holding the page. */
export function useProjectList() {
  return useQuery({ ...projectsQueryOptions(), refetchOnMount: "always" });
}
