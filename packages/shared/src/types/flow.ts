import type { FlowPlan } from "@szumworks/shared/schemas/flow";
import { RoutineKind } from "@szumworks/shared/types/routine";
import type { MemberRole } from "@szumworks/shared/types/team";

/** Which steps a run goes through. */
export const RunFlow = {
  ...RoutineKind,
  /** From an idea to an approved plan, cut into slices. Changes no code. */
  FEATURE: "feature",
  /** A change in several modules, one after another: a slice of a feature, or a task that names them. */
  MODULES: "modules",
  /** A task of the board in one module, or in the whole project. */
  TASK: "task"
} as const;

export type RunFlow = (typeof RunFlow)[keyof typeof RunFlow];

export const RunStepKind = {
  BASELINE: "baseline",
  BUILD: "build",
  DECISION: "decision",
  FIXES: "fixes",
  GATE: "gate",
  /** The checks of one module, before the next one starts. */
  MODULE_GATE: "module-gate",
  PLAN: "plan",
  PLAN_APPROVAL: "plan-approval",
  PLAN_REVIEW: "plan-review",
  PREPARE: "prepare",
  PUBLISH: "publish",
  QA: "qa",
  /** What the research could not settle, asked of the user. */
  QUESTIONS: "questions",
  /** A routine that changes nothing: what was found, and the cards made from it. */
  REPORT: "report",
  RESEARCH: "research",
  REVIEW: "review",
  SPEC_APPROVAL: "spec-approval",
  SPECIFICATION: "specification",
  /** The approved plan becomes tasks. */
  SPLIT: "split",
  TESTS: "tests",
  /** The change against the specification and every acceptance criterion. */
  VERIFY: "verify"
} as const;

export type RunStepKind = (typeof RunStepKind)[keyof typeof RunStepKind];

export const StepActor = { ENGINE: "engine", MEMBER: "member", USER: "user" } as const;

export type StepActor = (typeof StepActor)[keyof typeof StepActor];

/** What the step is repeated for. */
export const StepEach = {
  /** Every member of its role who is responsible for some of the modules. */
  MEMBER: "member",
  /** Every module in the order of their dependencies; neighbouring steps of this kind repeat together. */
  MODULE: "module",
  RUN: "run"
} as const;

export type StepEach = (typeof StepEach)[keyof typeof StepEach];

/** What decides whether the run goes past the step. */
export const StepGate = {
  /** Exit codes of the project's own commands. */
  CHECKS: "checks",
  /** The server reads the document and refuses one that does not hold together. */
  DOCUMENT: "document",
  /** The verdict of a member who did not do the work. Neighbouring ones are heard out before anything goes back. */
  REVIEW: "review",
  USER: "user"
} as const;

export type StepGate = (typeof StepGate)[keyof typeof StepGate];

export type FlowStep = {
  kind: RunStepKind;
  actor: StepActor;
  each: StepEach;
  /** Whose work it is. */
  role: MemberRole | null;
  gate: StepGate | null;
  /** Where the run goes when the gate says no. After the allowed rounds the user decides. */
  returnsTo: RunStepKind | null;
  /** Done once in a run, whatever is sent back later. */
  isOnce: boolean;
  /** Left out on the way forward; only something sent back leads here. */
  isRepair: boolean;
  /** Several members at the same time. */
  isParallel: boolean;
  /** A failure is retried from an earlier step instead of from this one. */
  retriesFrom: RunStepKind | null;
  /** With nothing changed here the run has done its work and ends. */
  endsUnchanged: boolean;
};

/** What decides about the steps of a run. Without a plan it goes through the built-in flow. */
export type FlowOfRun = { flow: RunFlow; flowPlan?: FlowPlan | null | undefined };

/** Codes, so that the server and the page can say it in either language. */
export const FlowProblem = {
  /** A flow without anything to change. */
  FIXED: "fixed",
  /** A step that protects the user stands somewhere else than it has to. */
  ORDER: "order",
  /** An optional step where it cannot do its work. */
  PLACE: "place",
  /** A step that protects the user has been taken out. */
  REMOVED: "removed",
  REPEATED: "repeated",
  ROLE: "role",
  /** A step that is not part of this flow. */
  UNKNOWN: "unknown",
  /** Only a member's verdict can be made advice. */
  VERDICT: "verdict"
} as const;

export type FlowProblem = (typeof FlowProblem)[keyof typeof FlowProblem];
