import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { getActivityOverview, getRepositoryDetails } from "./activity";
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

/** Under the projects' key, so whatever changes a project asks for its activity again. */
export function activityQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(getActivityOverview()), queryKey: ["projects", "overview"] });
}

/** What GitHub says: slow and seldom new, so apart from the projects and kept for a while. */
export function repositoryDetailsQueryOptions(id: string, remoteUrl: string | null) {
  return queryOptions({
    queryFn: () => unwrap(getRepositoryDetails(id)),
    queryKey: ["repository-details", id, remoteUrl],
    refetchOnMount: true,
    staleTime: 5 * 60_000
  });
}
