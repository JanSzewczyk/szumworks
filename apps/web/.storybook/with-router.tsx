import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from "@tanstack/react-router";
import type * as React from "react";

/** Its history tells where a story has led. */
export const storyRouter = createRouter({ history: createMemoryHistory(), routeTree: createRootRoute() });

/** For components with links: they get an address and lead nowhere. */
export function withRouter(Story: React.ComponentType) {
  return (
    <RouterContextProvider router={storyRouter}>
      <Story />
    </RouterContextProvider>
  );
}
