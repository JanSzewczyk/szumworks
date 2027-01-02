import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { getProject, listProfiles, listProjects } from "./projects";

export function projectsQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(listProjects()), queryKey: ["projects"] });
}

export function projectQueryOptions(id: string) {
  return queryOptions({ queryFn: () => unwrap(getProject(id)), queryKey: ["projects", id] });
}

export function profilesQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(listProfiles()), queryKey: ["profiles"] });
}
