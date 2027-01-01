import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@szum-tech/design-system";
import { useQuery } from "@tanstack/react-query";
import { Link, useMatches } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { queries } from "~/api/queries.ts";

import { breadcrumbTrail, type TrailNames } from "./breadcrumb-trail.ts";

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

export function AppBreadcrumbs() {
  const { t } = useTranslation("app");
  const match = useMatches({ select: (matches) => matches.at(-1) });
  const params: Record<string, string> = match?.params ?? {};
  const names = useTrailNames(params);
  const trail = breadcrumbTrail(match?.fullPath ?? "", params, names);

  return (
    <Breadcrumb aria-label={t("breadcrumbs")} className="min-w-0">
      <BreadcrumbList className="flex-nowrap">
        {trail.map((crumb, index) => (
          <React.Fragment key={crumb.link?.to ?? "page"}>
            {index > 0 ? <BreadcrumbSeparator className="max-sm:hidden" /> : null}
            <BreadcrumbItem className={crumb.link ? "shrink-0 max-sm:hidden" : "min-w-0"}>
              {crumb.link ? (
                <BreadcrumbLink asChild>
                  <Link {...crumb.link}>{crumb.label}</Link>
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage className="truncate">{crumb.label}</BreadcrumbPage>
              )}
            </BreadcrumbItem>
          </React.Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
