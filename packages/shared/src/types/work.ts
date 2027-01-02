/** The built-in agents, which hand out work by fixed rules. */
export const WorkAgent = {
  FOREMAN: "foreman",
  GUARD: "guard"
} as const;

export type WorkAgent = (typeof WorkAgent)[keyof typeof WorkAgent];

export const WorkKind = {
  CHECK: "check",
  ROUTINE: "routine",
  TASK: "task"
} as const;

export type WorkKind = (typeof WorkKind)[keyof typeof WorkKind];

export const WorkState = {
  /** Will not start until something changes. */
  ON_HOLD: "on-hold",
  /** Has its hour; nothing waits yet. */
  PLANNED: "planned",
  /** Starts by itself when its turn comes. */
  QUEUED: "queued",
  WORKING: "working"
} as const;

export type WorkState = (typeof WorkState)[keyof typeof WorkState];
