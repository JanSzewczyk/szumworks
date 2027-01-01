import type { Result } from "@szumworks/shared";
import { createRootRoute, createRoute, createRouter, redirect } from "@tanstack/react-router";

import { getProject, listProfiles, listProjects } from "./api/projects.ts";
import { getSystemStatus } from "./api/system.ts";
import { getAgentCatalog, getMemberDefaults, getNameCheck, getTeam, listTemplates } from "./api/team.ts";
import { AppShell } from "./components/app-shell.tsx";
import { PageError, PagePending } from "./components/load-states.tsx";
import { NewProjectPage } from "./features/projects/new-project-page.tsx";
import { ProjectPage } from "./features/projects/project-page.tsx";
import { ProjectsPage } from "./features/projects/projects-page.tsx";
import { SettingsPage } from "./features/settings/settings-page.tsx";
import { CatalogPage } from "./features/team/catalog-page.tsx";
import { MemberPage, NewMemberPage } from "./features/team/member-page.tsx";
import { NoProjects } from "./features/team/no-projects.tsx";
import { TeamPage } from "./features/team/team-page.tsx";
import { TemplatePage } from "./features/team/template-page.tsx";

/** A loader throws to the route's error boundary. */
async function load<T>(result: Promise<Result<T>>): Promise<T> {
  const [error, data] = await result;
  if (error) throw error;
  return data;
}

const rootRoute = createRootRoute({ component: AppShell });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/projekty" });
  }
});

const projectsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/projekty",
  loader: ({ abortController }) => load(listProjects(abortController.signal)),
  component: function ProjectsRoute() {
    return <ProjectsPage projects={projectsRoute.useLoaderData()} />;
  }
});

const newProjectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/projekty/nowy",
  loader: ({ abortController }) => load(listProfiles(abortController.signal)),
  component: function NewProjectRoute() {
    return <NewProjectPage profiles={newProjectRoute.useLoaderData()} />;
  }
});

const projectRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/projekty/$projectId",
  loader: async ({ abortController, params }) => {
    const [details, profiles] = await Promise.all([
      load(getProject(params.projectId, abortController.signal)),
      load(listProfiles(abortController.signal))
    ]);
    return { details, profiles };
  },
  component: function ProjectRoute() {
    const { details, profiles } = projectRoute.useLoaderData();
    return <ProjectPage details={details} key={details.project.id} profiles={profiles} />;
  }
});

const teamRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/zespol",
  loader: async ({ abortController }) => {
    const [first] = await load(listProjects(abortController.signal));
    if (first) throw redirect({ to: "/zespol/$projectId", params: { projectId: first.id } });
  },
  component: NoProjects
});

const projectTeamRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/zespol/$projectId",
  loader: async ({ abortController: { signal }, params: { projectId } }) => {
    const [projects, members, templates] = await Promise.all([
      load(listProjects(signal)),
      load(getTeam(projectId, signal)),
      load(listTemplates(signal))
    ]);
    const project = projects.find((item) => item.id === projectId);
    if (!project) throw new Error("Nie ma takiego projektu");
    return { projects, project, members, templates };
  },
  component: function ProjectTeamRoute() {
    const data = projectTeamRoute.useLoaderData();
    return <TeamPage key={data.project.id} {...data} />;
  }
});

/** What a member form needs besides the member. */
async function loadMemberData(projectId: string, signal: AbortSignal) {
  const [{ project }, templates, catalog, limits] = await Promise.all([
    load(getProject(projectId, signal)),
    load(listTemplates(signal)),
    load(getAgentCatalog(signal)),
    load(getMemberDefaults(signal))
  ]);
  return { project, templates, catalog, limits };
}

const newMemberRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/zespol/$projectId/nowy",
  loader: ({ abortController, params }) => loadMemberData(params.projectId, abortController.signal),
  component: function NewMemberRoute() {
    return <NewMemberPage {...newMemberRoute.useLoaderData()} />;
  }
});

const memberRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/zespol/$projectId/$memberId",
  loader: async ({ abortController: { signal }, params }) => {
    const [data, members] = await Promise.all([
      loadMemberData(params.projectId, signal),
      load(getTeam(params.projectId, signal))
    ]);
    const member = members.find((item) => item.id === params.memberId);
    if (!member) throw new Error("Nie ma takiego członka zespołu");
    return { ...data, member };
  },
  component: function MemberRoute() {
    const data = memberRoute.useLoaderData();
    return <MemberPage key={data.member.id} {...data} />;
  }
});

const catalogRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/zespol/katalog",
  loader: async ({ abortController: { signal } }) => {
    const [catalog, findings, projects] = await Promise.all([
      load(getAgentCatalog(signal)),
      load(getNameCheck(signal)),
      load(listProjects(signal))
    ]);
    const teams = await Promise.all(projects.map((project) => load(getTeam(project.id, signal))));
    return { catalog, findings, projects, members: teams.flat() };
  },
  component: function CatalogRoute() {
    return <CatalogPage {...catalogRoute.useLoaderData()} />;
  }
});

const templateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/zespol/wzorce/$templateId",
  loader: async ({ abortController: { signal }, params }) => {
    const [templates, catalog, limits] = await Promise.all([
      load(listTemplates(signal)),
      load(getAgentCatalog(signal)),
      load(getMemberDefaults(signal))
    ]);
    const template = templates.find((item) => item.id === params.templateId) ?? null;
    if (!template && params.templateId !== "nowy") throw new Error("Nie ma takiego wzorca");
    return { template, catalog, limits };
  },
  component: function TemplateRoute() {
    const data = templateRoute.useLoaderData();
    return <TemplatePage key={data.template?.id ?? "nowy"} {...data} />;
  }
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ustawienia",
  loader: async ({ abortController }) => {
    const [status, profiles, limits, catalog] = await Promise.all([
      load(getSystemStatus(abortController.signal)),
      load(listProfiles(abortController.signal)),
      load(getMemberDefaults(abortController.signal)),
      load(getAgentCatalog(abortController.signal))
    ]);
    return { status, profiles, limits, catalog };
  },
  component: function SettingsRoute() {
    return <SettingsPage {...settingsRoute.useLoaderData()} />;
  }
});

export const router = createRouter({
  /**
   * Forms copy loader data into their own state, so a revisit has to wait for fresh data: a cached copy
   * would show old values and the next save would write them back.
   */
  defaultGcTime: 0,
  routeTree: rootRoute.addChildren([
    indexRoute,
    projectsRoute,
    newProjectRoute,
    projectRoute,
    teamRoute,
    projectTeamRoute,
    newMemberRoute,
    memberRoute,
    templateRoute,
    catalogRoute,
    settingsRoute
  ]),
  defaultPendingComponent: PagePending,
  defaultErrorComponent: PageError,
  /** Data changes outside this page too, so a visit always loads it again. */
  defaultStaleTime: 0
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
