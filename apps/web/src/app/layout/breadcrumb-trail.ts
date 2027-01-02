import type { LinkProps } from "@tanstack/react-router";
import i18next from "i18next";

import { flowName, isRunFlow } from "~/utils/flow-name";

export type Crumb = {
  label: string;
  /** Missing on the page the user is on. */
  link?: Pick<LinkProps, "params" | "to">;
};

/** The ids in the address that change the trail. */
export type TrailParams = { flowId?: string; projectId?: string; templateId?: string };

/** Names the addresses only hold ids for; `undefined` until the page has loaded them. */
export type TrailNames = {
  member?: string | undefined;
  project?: string | undefined;
  run?: string | undefined;
  template?: string | undefined;
};

/** Leaves out a name that is not known yet, so the links above it work from the start. */
function named(label: string | undefined, link?: Crumb["link"]): Array<Crumb> {
  if (label === undefined) return [];
  return [link ? { label, link } : { label }];
}

/** The way to a page, by the path of its route. */
export function breadcrumbTrail(path: string, params: TrailParams, names: TrailNames): Array<Crumb> {
  const team: Crumb = { label: i18next.t("nav:team"), link: { to: "/team" } };
  const { flowId = "" } = params;
  const flow = isRunFlow(flowId) ? flowName(flowId) : undefined;
  const ofProject = { projectId: params.projectId ?? "" };
  const project: Array<Crumb> = [
    { label: i18next.t("nav:projects"), link: { to: "/projects" } },
    ...named(names.project, { params: ofProject, to: "/projects/$projectId" })
  ];
  const projectTeam: Crumb = {
    label: i18next.t("nav:team"),
    link: { params: ofProject, to: "/projects/$projectId/team" }
  };

  switch (path) {
    case "/dashboard":
      return [{ label: i18next.t("nav:dashboard") }];
    case "/tasks":
      return [{ label: i18next.t("nav:tasks") }];
    case "/runs":
      return [{ label: i18next.t("nav:runs") }];
    case "/runs/$runId":
      return [{ label: i18next.t("nav:runs"), link: { to: "/runs" } }, ...named(names.run)];
    case "/statistics":
      return [{ label: i18next.t("nav:statistics") }];
    case "/evaluations":
      return [{ label: i18next.t("nav:evaluations") }];
    case "/evaluations/new":
      return [
        { label: i18next.t("nav:evaluations"), link: { to: "/evaluations" } },
        { label: i18next.t("evaluations:new") }
      ];
    case "/evaluations/$evaluationId":
      return [
        { label: i18next.t("nav:evaluations"), link: { to: "/evaluations" } },
        { label: i18next.t("evaluations:variants") }
      ];
    case "/evaluations/runs/$runId":
      return [
        { label: i18next.t("nav:evaluations"), link: { to: "/evaluations" } },
        { label: i18next.t("evaluations:run") }
      ];
    case "/schedule":
      return [{ label: i18next.t("nav:schedule") }];
    case "/flows":
      return [{ label: i18next.t("nav:flows") }];
    case "/flows/$flowId":
      return [{ label: i18next.t("nav:flows"), link: { to: "/flows" } }, ...named(flow)];
    case "/flows/$flowId/edit":
      return [
        { label: i18next.t("nav:flows"), link: { to: "/flows" } },
        ...named(flow, { params: { flowId }, to: "/flows/$flowId" }),
        { label: i18next.t("flows:editPage") }
      ];
    case "/settings":
      return [{ label: i18next.t("nav:settings") }];
    case "/projects":
      return [{ label: i18next.t("nav:projects") }];
    case "/projects/new":
      return [
        { label: i18next.t("nav:projects"), link: { to: "/projects" } },
        { label: i18next.t("common:addProject") }
      ];
    case "/projects/$projectId":
    case "/projects/$projectId/":
    case "/projects/$projectId/config":
    case "/projects/$projectId/gate":
    case "/projects/$projectId/schedule":
      return [{ label: i18next.t("nav:projects"), link: { to: "/projects" } }, ...named(names.project)];
    case "/projects/$projectId/team":
      return [...project, { label: i18next.t("nav:team") }];
    case "/projects/$projectId/team/new":
      return [...project, projectTeam, { label: i18next.t("team:newMember") }];
    case "/projects/$projectId/team/$memberId":
      return [...project, projectTeam, ...named(names.member)];
    case "/team":
      return [{ label: i18next.t("nav:team") }];
    case "/team/foreman":
      return [team, { label: i18next.t("factory:foreman.title") }];
    case "/team/guard":
      return [team, { label: i18next.t("guard:title") }];
    case "/team/$agentId":
      return [team, ...named(names.template)];
    case "/team/catalog":
      return [team, { label: i18next.t("catalog:title") }];
    case "/team/templates/$templateId":
      return [team, ...named(params.templateId === "new" ? i18next.t("team:newTemplate") : names.template)];
    default:
      return [];
  }
}
