import type { Project } from "@szumworks/shared/schemas/project";
import type { Member } from "@szumworks/shared/schemas/team";
import { useQueries } from "@tanstack/react-query";
import type { Refresh } from "~/lib/query-client";
import { teamQueryOptions } from "../api/query-options";

/** The members of all these projects. */
export function useTeams(projects: Array<Project>, refresh?: Refresh): Array<Member> {
  return useQueries({
    combine: (results) => results.flatMap((result) => result.data ?? []),
    queries: projects.map((project) => ({ ...teamQueryOptions(project.id), ...refresh }))
  });
}
