/** Work the factory does in a project at regular intervals. Each kind is also the flow of its runs. */
export const RoutineKind = {
  COVERAGE: "coverage",
  DEAD_CODE: "dead-code",
  DEPENDENCIES: "dependencies",
  /** Patch versions of development tools alone: the one change that may be merged without the user. */
  DEV_TOOLS: "dev-tools",
  /** Looks for improvements worth proposing. */
  DISCOVERY: "discovery",
  REPOSITORY: "repository",
  TRIAGE: "triage"
} as const;

export type RoutineKind = (typeof RoutineKind)[keyof typeof RoutineKind];
