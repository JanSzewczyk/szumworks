import { LineKind, TaskPriority, TaskState } from "@szumworks/shared";

export const STATE_LABELS: Record<TaskState, string> = {
  [TaskState.IDEA]: "Pomysły",
  [TaskState.READY]: "Gotowe",
  [TaskState.DOING]: "W toku",
  [TaskState.REVIEW]: "Do przeglądu",
  [TaskState.BLOCKED]: "Zablokowane",
  [TaskState.DONE]: "Zrobione"
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  [TaskPriority.HIGH]: "Wysoki",
  [TaskPriority.MEDIUM]: "Średni",
  [TaskPriority.LOW]: "Niski"
};

export const PRIORITY_VARIANTS = {
  [TaskPriority.HIGH]: "error",
  [TaskPriority.MEDIUM]: "warning",
  [TaskPriority.LOW]: "secondary"
} as const;

export const LINE_LABELS: Record<LineKind, string> = {
  [LineKind.MAINTENANCE]: "Utrzymanie",
  [LineKind.FEATURES]: "Nowe funkcje",
  [LineKind.DISCOVERY]: "Odkrywanie"
};

/** Orders of the choices on screen; object keys are kept sorted by Biome and say nothing about it. */
export const PRIORITY_ORDER: Array<TaskPriority> = [TaskPriority.HIGH, TaskPriority.MEDIUM, TaskPriority.LOW];

export const LINE_ORDER: Array<LineKind> = [LineKind.MAINTENANCE, LineKind.FEATURES, LineKind.DISCOVERY];
