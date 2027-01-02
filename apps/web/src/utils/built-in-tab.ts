/** The tabs of the pages of the foreman and the guard. */
export const BUILT_IN_TABS = ["overview", "config"] as const;

export type BuiltInTab = (typeof BUILT_IN_TABS)[number];

/** The tab named in the address; the overview when the address names none or an unknown one. */
export function parseBuiltInTab(value: unknown): BuiltInTab {
  return BUILT_IN_TABS.find((tab) => tab === value) ?? "overview";
}

export type BuiltInSearch = {
  tab?: BuiltInTab;
  /** The project whose dialog is open over the configuration. */
  project?: string;
};

export function parseBuiltInSearch({ project, tab }: Record<string, unknown>): BuiltInSearch {
  if (tab === undefined) return {};
  const parsed = parseBuiltInTab(tab);
  return parsed === "config" && typeof project === "string" && project ? { project, tab: parsed } : { tab: parsed };
}
