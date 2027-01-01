import { createRootRoute, createRoute, createRouter, redirect } from "@tanstack/react-router";

import { getSystemStatus } from "./api/system.ts";
import { AppShell } from "./components/app-shell.tsx";
import { ProjectsPage } from "./features/projects/projects-page.tsx";
import { SettingsError, SettingsPage, SettingsPending } from "./features/settings/settings-page.tsx";
import { TeamPage } from "./features/team/team-page.tsx";

const rootRoute = createRootRoute({ component: AppShell });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/projekty" });
  }
});

const projectsRoute = createRoute({ getParentRoute: () => rootRoute, path: "/projekty", component: ProjectsPage });

const teamRoute = createRoute({ getParentRoute: () => rootRoute, path: "/zespol", component: TeamPage });

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/ustawienia",
  loader: async ({ abortController }) => {
    const [error, status] = await getSystemStatus(abortController.signal);
    if (error) throw error;
    return status;
  },
  component: function SettingsRoute() {
    return <SettingsPage status={settingsRoute.useLoaderData()} />;
  },
  pendingComponent: SettingsPending,
  errorComponent: SettingsError
});

export const router = createRouter({
  routeTree: rootRoute.addChildren([indexRoute, projectsRoute, teamRoute, settingsRoute])
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
