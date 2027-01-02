import { CheckKind } from "@szumworks/shared/types/check";
import { TaskPriority } from "@szumworks/shared/types/task";

/** The order on screen; Biome sorts the keys above. */
export const CHECK_KINDS: ReadonlyArray<CheckKind> = [
  CheckKind.DEPENDABOT,
  CheckKind.CI,
  CheckKind.SECURITY,
  CheckKind.GATE,
  CheckKind.NAMES
];

/** Of the task a check reports. */
export const CHECK_PRIORITIES: Record<CheckKind, TaskPriority> = {
  ci: TaskPriority.HIGH,
  dependabot: TaskPriority.MEDIUM,
  gate: TaskPriority.HIGH,
  names: TaskPriority.LOW,
  security: TaskPriority.HIGH
};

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
