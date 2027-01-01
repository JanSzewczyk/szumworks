import { LineKind } from "@szumworks/shared/project";
import { TaskPriority } from "@szumworks/shared/task";

export const PRIORITY_VARIANTS = {
  [TaskPriority.HIGH]: "error",
  [TaskPriority.MEDIUM]: "warning",
  [TaskPriority.LOW]: "secondary"
} as const;

/** Orders of the choices on screen; object keys are kept sorted by Biome and say nothing about it. */
export const PRIORITY_ORDER: Array<TaskPriority> = [TaskPriority.HIGH, TaskPriority.MEDIUM, TaskPriority.LOW];

export const LINE_ORDER: Array<LineKind> = [LineKind.MAINTENANCE, LineKind.FEATURES, LineKind.DISCOVERY];
