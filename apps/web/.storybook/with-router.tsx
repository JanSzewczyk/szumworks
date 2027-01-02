import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from "@tanstack/react-router";
import type * as React from "react";

const router = createRouter({ history: createMemoryHistory(), routeTree: createRootRoute() });

/** For components with links: they get an address and lead nowhere. */
export function withRouter(Story: React.ComponentType) {
  return (
    <RouterContextProvider router={router}>
      <Story />
    </RouterContextProvider>
  );
}
