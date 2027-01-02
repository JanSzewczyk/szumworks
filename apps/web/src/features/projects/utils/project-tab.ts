export const PROJECT_TABS = ["overview", "gate", "schedule", "config"] as const;

export type ProjectTab = (typeof PROJECT_TABS)[number];

export function parseProjectTab(value: unknown): ProjectTab {
  return PROJECT_TABS.find((tab) => tab === value) ?? "overview";
}
