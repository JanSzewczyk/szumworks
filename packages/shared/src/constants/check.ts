import { CheckKind } from "@szumworks/shared/types/check";

/** The order on screen; Biome sorts the keys above. */
export const CHECK_KINDS: ReadonlyArray<CheckKind> = [
  CheckKind.DEPENDABOT,
  CheckKind.CI,
  CheckKind.SECURITY,
  CheckKind.GATE,
  CheckKind.NAMES
];

const HOUR = 60;

const DAY = 1440;

const WEEK = 10_080;

/** In minutes, as literals: each one names its text in the page's `schedule` namespace. */
export const CHECK_INTERVALS = [HOUR, 360, DAY, WEEK] as const;

export const DEFAULT_INTERVALS: Record<CheckKind, number> = {
  ci: HOUR,
  dependabot: DAY,
  gate: WEEK,
  names: DAY,
  security: DAY
};
