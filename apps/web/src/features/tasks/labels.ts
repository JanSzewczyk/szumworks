import { LineKind } from "@szumworks/shared/types/project";
import { TaskKind, TaskPriority } from "@szumworks/shared/types/task";

export const PRIORITY_VARIANTS = {
  [TaskPriority.HIGH]: "error",
  [TaskPriority.MEDIUM]: "warning",
  [TaskPriority.LOW]: "secondary"
} as const;

/** Orders of the choices on screen; object keys are kept sorted by Biome and say nothing about it. */
/** What the user can make; slices come from an approved plan. */
export const KIND_ORDER = [TaskKind.TASK, TaskKind.FEATURE] as const;

export const PRIORITY_ORDER: Array<TaskPriority> = [TaskPriority.HIGH, TaskPriority.MEDIUM, TaskPriority.LOW];

export const LINE_ORDER: Array<LineKind> = [LineKind.MAINTENANCE, LineKind.FEATURES, LineKind.DISCOVERY];
