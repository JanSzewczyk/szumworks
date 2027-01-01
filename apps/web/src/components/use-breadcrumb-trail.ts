import { useQuery } from "@tanstack/react-query";
import { useMatches } from "@tanstack/react-router";

import { queries } from "~/api/queries.ts";

import { breadcrumbTrail, type Crumb, type TrailNames } from "./breadcrumb-trail.ts";

/** Reads what the page's loader has fetched and never asks the server itself. */
function useTrailNames({ memberId, projectId = "", templateId }: Record<string, string | undefined>): TrailNames {
  /** Not `skipToken`: the query is shared, and a page's own refetch would then have no function to call. */
  const cached = { enabled: false };
  const { data: projects } = useQuery({ ...queries.projects(), ...cached });
  const { data: details } = useQuery({ ...queries.project(projectId), ...cached });
  const { data: members } = useQuery({ ...queries.team(projectId), ...cached });
  const { data: templates } = useQuery({ ...queries.templates(), ...cached });

  return {
    member: members?.find((member) => member.id === memberId)?.settings.name,
    project: details?.project.name ?? projects?.find((project) => project.id === projectId)?.name,
    template: templates?.find((template) => template.id === templateId)?.settings.name
  };
}

/** The way to the current page. */
export function useBreadcrumbTrail(): Array<Crumb> {
  const match = useMatches({ select: (matches) => matches.at(-1) });
  const params: Record<string, string> = match?.params ?? {};
  const names = useTrailNames(params);

  return breadcrumbTrail(match?.fullPath ?? "", params, names);
}
