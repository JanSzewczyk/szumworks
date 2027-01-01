export const TaskState = {
  BLOCKED: "blocked",
  DOING: "doing",
  DONE: "done",
  IDEA: "idea",
  READY: "ready",
  REVIEW: "review"
} as const;

export type TaskState = (typeof TaskState)[keyof typeof TaskState];

export const TaskPriority = {
  HIGH: "high",
  LOW: "low",
  MEDIUM: "medium"
} as const;

export type TaskPriority = (typeof TaskPriority)[keyof typeof TaskPriority];

export const TaskKind = {
  /** An idea that becomes a specification, a plan and slices before anything is built. */
  FEATURE: "feature",
  /** A part of an approved plan that works by itself and gets its own pull request. Only the engine makes them. */
  SLICE: "slice",
  TASK: "task"
} as const;

export type TaskKind = (typeof TaskKind)[keyof typeof TaskKind];
