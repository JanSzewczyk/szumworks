import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { getProject, listGateRuns, listProfiles, listProjects } from "./projects";

export function projectsQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(listProjects()), queryKey: ["projects"] });
}

export function projectQueryOptions(id: string) {
  return queryOptions({ queryFn: () => unwrap(getProject(id)), queryKey: ["projects", id] });
}

/** Under the project's key, so what invalidates the project asks for its history again. */
export function gateRunsQueryOptions(id: string) {
  return queryOptions({ queryFn: () => unwrap(listGateRuns(id)), queryKey: ["projects", id, "gate-runs"] });
}

export function profilesQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(listProfiles()), queryKey: ["profiles"] });
}
