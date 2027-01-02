export const FOREMAN_TABS = ["overview", "config"] as const;

export type ForemanTab = (typeof FOREMAN_TABS)[number];

/** The tab named in the address; the overview when the address names none or an unknown one. */
export function parseForemanTab(value: unknown): ForemanTab {
  return FOREMAN_TABS.find((tab) => tab === value) ?? "overview";
}

export type ForemanSearch = {
  tab?: ForemanTab;
  /** The project whose dialog is open over the configuration. */
  project?: string;
};

export function parseForemanSearch({ project, tab }: Record<string, unknown>): ForemanSearch {
  if (tab === undefined) return {};
  const parsed = parseForemanTab(tab);
  return parsed === "config" && typeof project === "string" && project ? { project, tab: parsed } : { tab: parsed };
}
