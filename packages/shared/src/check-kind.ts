/** The checks of the project guard. */
export const CheckKind = {
  CI: "ci",
  DEPENDABOT: "dependabot",
  GATE: "gate",
  NAMES: "names",
  SECURITY: "security"
} as const;

export type CheckKind = (typeof CheckKind)[keyof typeof CheckKind];

/** The order on screen; Biome sorts the keys above. */
export const CHECK_KINDS: ReadonlyArray<CheckKind> = [
  CheckKind.DEPENDABOT,
  CheckKind.CI,
  CheckKind.SECURITY,
  CheckKind.GATE,
  CheckKind.NAMES
];
