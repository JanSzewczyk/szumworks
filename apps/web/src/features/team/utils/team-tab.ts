/** The tabs of `/team`. */
export const TEAM_TABS = ["agents", "work"] as const;

export type TeamTab = (typeof TEAM_TABS)[number];

/** The tab named in the address; the agents when the address names none or an unknown one. */
export function parseTeamTab(value: unknown): TeamTab {
  return TEAM_TABS.find((tab) => tab === value) ?? "agents";
}

export type TeamSearch = {
  /** The dialog over the page. */
  dialog?: "add";
  tab?: TeamTab;
};

export function parseTeamSearch({ dialog, tab }: Record<string, unknown>): TeamSearch {
  return {
    ...(dialog === "add" ? { dialog } : {}),
    ...(tab === undefined ? {} : { tab: parseTeamTab(tab) })
  };
}
