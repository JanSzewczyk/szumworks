import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { getProjectsFolder, listFolders } from "./folders";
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

/** The disk changes outside the app, so opening a list reads it again. */
export function foldersQueryOptions(path: string) {
  return queryOptions({ queryFn: () => unwrap(listFolders(path)), queryKey: ["folders", path], staleTime: 0 });
}

export function projectsFolderQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(getProjectsFolder()), queryKey: ["projects-folder"], staleTime: 0 });
}
