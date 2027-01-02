export const FOREMAN_TABS = ["overview", "config"] as const;

export type ForemanTab = (typeof FOREMAN_TABS)[number];

/** The tab named in the address; the overview when the address names none or an unknown one. */
export function parseForemanTab(value: unknown): ForemanTab {
  return FOREMAN_TABS.find((tab) => tab === value) ?? "overview";
}
