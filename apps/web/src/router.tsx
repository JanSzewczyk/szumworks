import type { Result } from "@szumworks/shared";
import { createRootRoute, createRoute, createRouter, redirect } from "@tanstack/react-router";

import { getBoard } from "./api/board.ts";
import { listChecks } from "./api/checks.ts";
import { getProject, listProfiles, listProjects } from "./api/projects.ts";
import { getSystemStatus } from "./api/system.ts";
import { listTasks } from "./api/tasks.ts";
import { getAgentCatalog, getMemberDefaults, getNameCheck, getTeam, listTemplates } from "./api/team.ts";
import { AppShell } from "./components/app-shell.tsx";
import { PageError, PagePending } from "./components/load-states.tsx";
import { DashboardPage } from "./features/dashboard/dashboard-page.tsx";
import { NewProjectPage } from "./features/projects/new-project-page.tsx";
import { ProjectPage } from "./features/projects/project-page.tsx";
import { ProjectsPage } from "./features/projects/projects-page.tsx";
import { SchedulePage } from "./features/schedule/schedule-page.tsx";
import { SettingsPage } from "./features/settings/settings-page.tsx";
import { TasksPage } from "./features/tasks/tasks-page.tsx";
import { CatalogPage } from "./features/team/catalog-page.tsx";
import { MemberPage, NewMemberPage } from "./features/team/member-page.tsx";
import { NoProjects } from "./features/team/no-projects.tsx";
import { TeamPage } from "./features/team/team-page.tsx";
import { TemplatePage } from "./features/team/template-page.tsx";
import { ui } from "./i18n/index.ts";

/** A loader throws to the route's error boundary. */
async function load<T>(result: Promise<Result<T>>): Promise<T> {
  const [error, data] = await result;
  if (error) throw error;
  return data;
}

const rootRoute = createRootRoute({ component: AppShell });

const indexRoute = createRoute({
  beforeLoad: () => {
    throw redirect({ to: "/pulpit" });
  },
  getParentRoute: () => rootRoute,
  path: "/"
});

const dashboardRoute = createRoute({
  component: function DashboardRoute() {
    return <DashboardPage {...dashboardRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: async ({ abortController: { signal } }) => {
    const [projects, tasks, checks] = await Promise.all([
      load(listProjects(signal)),
      load(listTasks(signal)),
      load(listChecks(signal))
    ]);
    return { checks, projects, tasks };
  },
  path: "/pulpit"
});

const tasksRoute = createRoute({
  component: function TasksRoute() {
    const navigate = tasksRoute.useNavigate();
    return (
      <TasksPage
        {...tasksRoute.useLoaderData()}
        onOpenChange={(task) => void navigate({ replace: true, search: task ? { task } : {} })}
        openId={tasksRoute.useSearch().task}
      />
    );
  },
  getParentRoute: () => rootRoute,
  loader: async ({ abortController: { signal } }) => {
    const [projects, tasks, board] = await Promise.all([
      load(listProjects(signal)),
      load(listTasks(signal)),
      load(getBoard(signal))
    ]);
    const teams = await Promise.all(projects.map((project) => load(getTeam(project.id, signal))));
    return { board, members: teams.flat(), projects, tasks };
  },
  path: "/zadania",
  validateSearch: (search: Record<string, unknown>): { task?: string } =>
    typeof search.task === "string" ? { task: search.task } : {}
});

const scheduleRoute = createRoute({
  component: function ScheduleRoute() {
    return <SchedulePage {...scheduleRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: async ({ abortController: { signal } }) => {
    const [projects, checks] = await Promise.all([load(listProjects(signal)), load(listChecks(signal))]);
    return { checks, projects };
  },
  path: "/harmonogram"
});

const projectsRoute = createRoute({
  component: function ProjectsRoute() {
    return <ProjectsPage projects={projectsRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ abortController }) => load(listProjects(abortController.signal)),
  path: "/projekty"
});

const newProjectRoute = createRoute({
  component: function NewProjectRoute() {
    return <NewProjectPage profiles={newProjectRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ abortController }) => load(listProfiles(abortController.signal)),
  path: "/projekty/nowy"
});

const projectRoute = createRoute({
  component: function ProjectRoute() {
    const { details, profiles } = projectRoute.useLoaderData();
    return <ProjectPage details={details} key={details.project.id} profiles={profiles} />;
  },
  getParentRoute: () => rootRoute,
  loader: async ({ abortController, params }) => {
    const [details, profiles] = await Promise.all([
      load(getProject(params.projectId, abortController.signal)),
      load(listProfiles(abortController.signal))
    ]);
    return { details, profiles };
  },
  path: "/projekty/$projectId"
});

const teamRoute = createRoute({
  component: NoProjects,
  getParentRoute: () => rootRoute,
  loader: async ({ abortController }) => {
    const [first] = await load(listProjects(abortController.signal));
    if (first) throw redirect({ params: { projectId: first.id }, to: "/zespol/$projectId" });
  },
  path: "/zespol"
});

const projectTeamRoute = createRoute({
  component: function ProjectTeamRoute() {
    const data = projectTeamRoute.useLoaderData();
    return <TeamPage key={data.project.id} {...data} />;
  },
  getParentRoute: () => rootRoute,
  loader: async ({ abortController: { signal }, params: { projectId } }) => {
    const [projects, members, templates, checks] = await Promise.all([
      load(listProjects(signal)),
      load(getTeam(projectId, signal)),
      load(listTemplates(signal)),
      load(listChecks(signal))
    ]);
    const project = projects.find((item) => item.id === projectId);
    if (!project) throw new Error(ui().app.noProject);
    return { checks: checks.filter((check) => check.projectId === projectId), members, project, projects, templates };
  },
  path: "/zespol/$projectId"
});

/** What a member form needs besides the member. */
async function loadMemberData(projectId: string, signal: AbortSignal) {
  const [{ project }, templates, catalog, limits] = await Promise.all([
    load(getProject(projectId, signal)),
    load(listTemplates(signal)),
    load(getAgentCatalog(signal)),
    load(getMemberDefaults(signal))
  ]);
  return { catalog, limits, project, templates };
}

const newMemberRoute = createRoute({
  component: function NewMemberRoute() {
    return <NewMemberPage {...newMemberRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: ({ abortController, params }) => loadMemberData(params.projectId, abortController.signal),
  path: "/zespol/$projectId/nowy"
});

const memberRoute = createRoute({
  component: function MemberRoute() {
    const data = memberRoute.useLoaderData();
    return <MemberPage key={data.member.id} {...data} />;
  },
  getParentRoute: () => rootRoute,
  loader: async ({ abortController: { signal }, params }) => {
    const [data, members] = await Promise.all([
      loadMemberData(params.projectId, signal),
      load(getTeam(params.projectId, signal))
    ]);
    const member = members.find((item) => item.id === params.memberId);
    if (!member) throw new Error(ui().app.noMember);
    return { ...data, member };
  },
  path: "/zespol/$projectId/$memberId"
});

const catalogRoute = createRoute({
  component: function CatalogRoute() {
    return <CatalogPage {...catalogRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: async ({ abortController: { signal } }) => {
    const [catalog, findings, projects] = await Promise.all([
      load(getAgentCatalog(signal)),
      load(getNameCheck(signal)),
      load(listProjects(signal))
    ]);
    const teams = await Promise.all(projects.map((project) => load(getTeam(project.id, signal))));
    return { catalog, findings, members: teams.flat(), projects };
  },
  path: "/zespol/katalog"
});

const templateRoute = createRoute({
  component: function TemplateRoute() {
    const data = templateRoute.useLoaderData();
    return <TemplatePage key={data.template?.id ?? "nowy"} {...data} />;
  },
  getParentRoute: () => rootRoute,
  loader: async ({ abortController: { signal }, params }) => {
    const [templates, catalog, limits] = await Promise.all([
      load(listTemplates(signal)),
      load(getAgentCatalog(signal)),
      load(getMemberDefaults(signal))
    ]);
    const template = templates.find((item) => item.id === params.templateId) ?? null;
    if (!template && params.templateId !== "nowy") throw new Error(ui().app.noTemplate);
    return { catalog, limits, template };
  },
  path: "/zespol/wzorce/$templateId"
});

const settingsRoute = createRoute({
  component: function SettingsRoute() {
    return <SettingsPage {...settingsRoute.useLoaderData()} />;
  },
  getParentRoute: () => rootRoute,
  loader: async ({ abortController }) => {
    const [status, profiles, limits, catalog] = await Promise.all([
      load(getSystemStatus(abortController.signal)),
      load(listProfiles(abortController.signal)),
      load(getMemberDefaults(abortController.signal)),
      load(getAgentCatalog(abortController.signal))
    ]);
    return { catalog, limits, profiles, status };
  },
  path: "/ustawienia"
});

export const router = createRouter({
  defaultErrorComponent: PageError,
  /**
   * Forms copy loader data into their own state, so a revisit has to wait for fresh data: a cached copy
   * would show old values and the next save would write them back.
   */
  defaultGcTime: 0,
  defaultPendingComponent: PagePending,
  /** Data changes outside this page too, so a visit always loads it again. */
  defaultStaleTime: 0,
  routeTree: rootRoute.addChildren([
    indexRoute,
    dashboardRoute,
    tasksRoute,
    scheduleRoute,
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
  ])
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
