import type { LinkProps } from "@tanstack/react-router";

import { ui } from "~/i18n/index.ts";

export type Crumb = {
  label: string;
  /** Missing on the page the user is on. */
  link?: Pick<LinkProps, "params" | "to">;
};

/** The ids in the address that change the trail. */
export type TrailParams = { projectId?: string; templateId?: string };

/** Names the addresses only hold ids for; `undefined` until the page has loaded them. */
export type TrailNames = {
  member?: string | undefined;
  project?: string | undefined;
  template?: string | undefined;
};

/** Leaves out a name that is not known yet, so the links above it work from the start. */
function named(label: string | undefined, link?: Crumb["link"]): Array<Crumb> {
  if (label === undefined) return [];
  return [link ? { label, link } : { label }];
}

/** The way to a page, by the path of its route. */
export function breadcrumbTrail(path: string, params: TrailParams, names: TrailNames): Array<Crumb> {
  const { catalog, nav, projects, team: text } = ui();
  const team: Crumb = { label: nav.team, link: { to: "/team" } };
  const project: Crumb["link"] = { params: { projectId: params.projectId ?? "" }, to: "/team/$projectId" };

  switch (path) {
    case "/dashboard":
      return [{ label: nav.dashboard }];
    case "/tasks":
      return [{ label: nav.tasks }];
    case "/schedule":
      return [{ label: nav.schedule }];
    case "/settings":
      return [{ label: nav.settings }];
    case "/projects":
      return [{ label: nav.projects }];
    case "/projects/new":
      return [{ label: nav.projects, link: { to: "/projects" } }, { label: projects.new.title }];
    case "/projects/$projectId":
      return [{ label: nav.projects, link: { to: "/projects" } }, ...named(names.project)];
    case "/team":
      return [{ label: nav.team }];
    case "/team/$projectId":
      return [team, ...named(names.project)];
    case "/team/$projectId/new":
      return [team, ...named(names.project, project), { label: text.newMember }];
    case "/team/$projectId/$memberId":
      return [team, ...named(names.project, project), ...named(names.member)];
    case "/team/catalog":
      return [team, { label: catalog.title }];
    case "/team/templates/$templateId":
      return [team, ...named(params.templateId === "new" ? text.newTemplate : names.template)];
    default:
      return [];
  }
}
