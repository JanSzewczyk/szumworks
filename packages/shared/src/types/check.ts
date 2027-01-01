/** The checks of the project guard. */
export const CheckKind = {
  CI: "ci",
  DEPENDABOT: "dependabot",
  GATE: "gate",
  NAMES: "names",
  SECURITY: "security"
} as const;

export type CheckKind = (typeof CheckKind)[keyof typeof CheckKind];

export const CheckOutcome = {
  OK: "ok",
  PROBLEM: "problem",
  /** It could not be checked, so nothing is opened or closed. */
  UNKNOWN: "unknown"
} as const;

export type CheckOutcome = (typeof CheckOutcome)[keyof typeof CheckOutcome];
