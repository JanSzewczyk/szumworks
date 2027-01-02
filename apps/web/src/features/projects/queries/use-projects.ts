import type { Project } from "@szumworks/shared/schemas/project";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { Refresh } from "~/lib/query-client";
import { projectsQueryOptions } from "../api/query-options";

export function useProjects(refresh?: Refresh): Array<Project> {
  return useSuspenseQuery({ ...projectsQueryOptions(), ...refresh }).data;
}
