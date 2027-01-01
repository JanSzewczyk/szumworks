export const CaseSet = {
  /** Hard cases that often fail, to try a new model or flow on. */
  DEVELOPMENT: "development",
  /** Cases that should nearly always succeed, run after a change of agents or skills. */
  REGRESSION: "regression"
} as const;

export type CaseSet = (typeof CaseSet)[keyof typeof CaseSet];

/** What the commands of the project said about a case before any model was asked. */
export const CaseState = {
  /** The hidden tests pass without the change, so they cannot tell a good answer from none. */
  BLIND: "blind",
  /** The project does not build where the case begins, or the known answer does not pass. */
  BROKEN: "broken",
  CHECKING: "checking",
  READY: "ready"
} as const;

export type CaseState = (typeof CaseState)[keyof typeof CaseState];

export const VariantKind = {
  CURRENT: "current",
  /** The team as it is, with another version of a flow. */
  FLOW: "flow",
  MEMBER: "member",
  NO_TESTER: "no-tester",
  VERSION: "version"
} as const;

export type VariantKind = (typeof VariantKind)[keyof typeof VariantKind];

export const EvaluationStatus = { DONE: "done", RUNNING: "running", STOPPED: "stopped" } as const;

export type EvaluationStatus = (typeof EvaluationStatus)[keyof typeof EvaluationStatus];

export const StopReason = {
  BUDGET: "budget",
  /** Claude Code is not signed in, or something else that would fail every trial. */
  ERROR: "error",
  /** An agent, a skill or a plugin is not what it was at the start, so the rest would not be comparable. */
  SOURCES_CHANGED: "sources-changed",
  USER: "user"
} as const;

export type StopReason = (typeof StopReason)[keyof typeof StopReason];

export const TrialOutcome = {
  /** It asked a question, and in a trial there is nobody to answer. */
  ASKED: "asked",
  FAILED: "failed",
  PASSED: "passed",
  /** Nothing the variant could have done better: the budget ran out or the checkout could not be made. */
  VOID: "void"
} as const;

export type TrialOutcome = (typeof TrialOutcome)[keyof typeof TrialOutcome];

export const ChoiceKind = { APPLIED: "applied", KEPT: "kept" } as const;

export type ChoiceKind = (typeof ChoiceKind)[keyof typeof ChoiceKind];
