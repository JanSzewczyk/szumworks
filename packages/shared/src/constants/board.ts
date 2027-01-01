import type { LineKind } from "@szumworks/shared/types/project";
import type { TaskPriority, TaskState } from "@szumworks/shared/types/task";

/** Names of the board's columns and options on GitHub. */
export const BOARD_STATES: Record<TaskState, string> = {
  blocked: "Zablokowane",
  doing: "W toku",
  done: "Zrobione",
  idea: "Pomysły",
  ready: "Gotowe",
  review: "Do przeglądu"
};

export const BOARD_PRIORITIES: Record<TaskPriority, string> = { high: "Wysoki", low: "Niski", medium: "Średni" };

export const BOARD_LINES: Record<LineKind, string> = {
  discovery: "odkrywanie",
  features: "nowe funkcje",
  maintenance: "utrzymanie"
};
