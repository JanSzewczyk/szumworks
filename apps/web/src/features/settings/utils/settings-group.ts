export const SettingsGroup = {
  AUTONOMY: "autonomy",
  DATA: "data",
  FACTORY: "factory",
  GENERAL: "general",
  TEAM: "team"
} as const;

export type SettingsGroup = (typeof SettingsGroup)[keyof typeof SettingsGroup];

/** The group named in the address; the first one when the address names none or an unknown one. */
export function parseSettingsGroup(value: unknown): SettingsGroup {
  return Object.values(SettingsGroup).find((group) => group === value) ?? SettingsGroup.GENERAL;
}
