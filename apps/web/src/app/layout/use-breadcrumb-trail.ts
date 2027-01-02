import { useQuery } from "@tanstack/react-query";
import { useMatches } from "@tanstack/react-router";
import { projectQueryOptions, projectsQueryOptions } from "~/features/projects";
import { runQueryOptions } from "~/features/runs";
import { teamQueryOptions, templatesQueryOptions } from "~/features/team";

import { breadcrumbTrail, type Crumb, type TrailNames } from "./breadcrumb-trail";

/** Reads what the page's loader has fetched and never asks the server itself. */
function useTrailNames({
  agentId,
  memberId,
  projectId = "",
  runId = "",
  templateId = agentId
}: Record<string, string | undefined>): TrailNames {
  /** Not `skipToken`: the query is shared, and a page's own refetch would then have no function to call. */
  const cached = { enabled: false };
  const { data: projects } = useQuery({ ...projectsQueryOptions(), ...cached });
  const { data: details } = useQuery({ ...projectQueryOptions(projectId), ...cached });
  const { data: members } = useQuery({ ...teamQueryOptions(projectId), ...cached });
  const { data: run } = useQuery({ ...runQueryOptions(runId), ...cached });
  const { data: templates } = useQuery({ ...templatesQueryOptions(), ...cached });

  return {
    member: members?.find((member) => member.id === memberId)?.settings.name,
    project: details?.project.name ?? projects?.find((project) => project.id === projectId)?.name,
    run: run?.run.task.title,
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
