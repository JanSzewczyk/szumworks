import type { Result } from "@szumworks/shared";
import { createRootRoute, createRoute, createRouter, redirect } from "@tanstack/react-router";

import { getProject, listProfiles, listProjects } from "./api/projects.ts";
import { getSystemStatus } from "./api/system.ts";
import { AppShell } from "./components/app-shell.tsx";
import { PageError, PagePending } from "./components/load-states.tsx";
import { NewProjectPage } from "./features/projects/new-project-page.tsx";
import { ProjectPage } from "./features/projects/project-page.tsx";
import { ProjectsPage } from "./features/projects/projects-page.tsx";
import { SettingsPage } from "./features/settings/settings-page.tsx";
import { TeamPage } from "./features/team/team-page.tsx";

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

const teamRoute = createRoute({ getParentRoute: () => rootRoute, path: "/zespol", component: TeamPage });

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ustawienia",
  loader: async ({ abortController }) => {
    const [status, profiles] = await Promise.all([
      load(getSystemStatus(abortController.signal)),
      load(listProfiles(abortController.signal))
    ]);
    return { status, profiles };
  },
  component: function SettingsRoute() {
    const { status, profiles } = settingsRoute.useLoaderData();
    return <SettingsPage profiles={profiles} status={status} />;
  }
});

export const router = createRouter({
  routeTree: rootRoute.addChildren([
    indexRoute,
    projectsRoute,
    newProjectRoute,
    projectRoute,
    teamRoute,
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
