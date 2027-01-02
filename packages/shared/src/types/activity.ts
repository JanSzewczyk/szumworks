/** What a project's recent events are made of. */
export const ProjectEventKind = {
  CHECK: "check",
  COMMIT: "commit",
  GATE: "gate",
  TASK: "task"
} as const;

export type ProjectEventKind = (typeof ProjectEventKind)[keyof typeof ProjectEventKind];
