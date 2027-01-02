export const PROJECT_TABS = ["overview", "gate", "schedule", "config"] as const;

export type ProjectTab = (typeof PROJECT_TABS)[number];

/** Every tab is a page of its own. */
export const TAB_PATHS = {
  config: "/projects/$projectId/config",
  gate: "/projects/$projectId/gate",
  overview: "/projects/$projectId",
  schedule: "/projects/$projectId/schedule"
} as const satisfies Record<ProjectTab, string>;

/** The tab a route belongs to; the router ends the path of the first one with a slash. */
export function tabOfPath(path: string | undefined): ProjectTab {
  return PROJECT_TABS.find((tab) => TAB_PATHS[tab] === path) ?? "overview";
}
