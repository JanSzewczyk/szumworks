import { RoutineKind } from "@szumworks/shared/routine";
import { MemberRole } from "@szumworks/shared/team";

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

function step(kind: RunStepKind, actor: StepActor, values: Partial<Omit<FlowStep, "kind" | "actor">> = {}): FlowStep {
  return {
    actor,
    each: StepEach.RUN,
    endsUnchanged: false,
    gate: null,
    isOnce: false,
    isParallel: false,
    isRepair: false,
    kind,
    retriesFrom: null,
    returnsTo: null,
    role: null,
    ...values
  };
}

const { ENGINE, MEMBER, USER } = StepActor;
const { ARCHITECT, DEVELOPER, QA, RESEARCHER, REVIEWER, TESTER } = MemberRole;
const REPAIRED = { returnsTo: RunStepKind.FIXES } as const;

const PREPARE = step(RunStepKind.PREPARE, ENGINE, { isOnce: true });
/** A red starting point is repaired outside the run, so the next try starts from the repaired branch. */
const BASELINE = step(RunStepKind.BASELINE, ENGINE, {
  gate: StepGate.CHECKS,
  isOnce: true,
  retriesFrom: RunStepKind.PREPARE
});
const BUILD = step(RunStepKind.BUILD, MEMBER, { isOnce: true, role: DEVELOPER });
const TESTS = step(RunStepKind.TESTS, MEMBER, { isOnce: true, role: TESTER });
const FIXES = step(RunStepKind.FIXES, MEMBER, { isRepair: true, role: DEVELOPER });
const GATE = step(RunStepKind.GATE, ENGINE, { ...REPAIRED, gate: StepGate.CHECKS });
const REVIEW = step(RunStepKind.REVIEW, MEMBER, { ...REPAIRED, gate: StepGate.REVIEW, role: REVIEWER });
const DECISION = step(RunStepKind.DECISION, USER, { ...REPAIRED, gate: StepGate.USER });
const PUBLISH = step(RunStepKind.PUBLISH, ENGINE);
const REPORT = step(RunStepKind.REPORT, MEMBER);
const MODULE = { each: StepEach.MODULE } as const;

/**
 * The flows as the engine executes them and as the Flows page shows them. Nothing else says what comes after what:
 * the engine reads the next step from here and from the steps a run has saved.
 */
export const FLOWS: Record<RunFlow, ReadonlyArray<FlowStep>> = {
  [RunFlow.COVERAGE]: [PREPARE, { ...REPORT, role: TESTER }],
  [RunFlow.DEAD_CODE]: [PREPARE, { ...REPORT, role: REVIEWER }],
  /** New versions are proved by the project's own checks; there is no new behaviour to write tests for. */
  [RunFlow.DEPENDENCIES]: [
    PREPARE,
    BASELINE,
    { ...BUILD, endsUnchanged: true },
    FIXES,
    GATE,
    REVIEW,
    DECISION,
    PUBLISH
  ],
  [RunFlow.FEATURE]: [
    PREPARE,
    step(RunStepKind.SPECIFICATION, MEMBER, {
      gate: StepGate.DOCUMENT,
      returnsTo: RunStepKind.SPECIFICATION,
      role: ARCHITECT
    }),
    step(RunStepKind.SPEC_APPROVAL, USER, { gate: StepGate.USER, returnsTo: RunStepKind.SPECIFICATION }),
    step(RunStepKind.RESEARCH, MEMBER, { each: StepEach.MEMBER, isOnce: true, isParallel: true, role: RESEARCHER }),
    step(RunStepKind.QUESTIONS, ENGINE, { isOnce: true }),
    step(RunStepKind.PLAN, MEMBER, { gate: StepGate.DOCUMENT, returnsTo: RunStepKind.PLAN, role: ARCHITECT }),
    step(RunStepKind.PLAN_REVIEW, MEMBER, {
      gate: StepGate.REVIEW,
      returnsTo: RunStepKind.PLAN,
      role: ARCHITECT
    }),
    step(RunStepKind.PLAN_APPROVAL, USER, { gate: StepGate.USER, returnsTo: RunStepKind.PLAN }),
    step(RunStepKind.SPLIT, ENGINE, { gate: StepGate.DOCUMENT, returnsTo: RunStepKind.PLAN })
  ],
  [RunFlow.MODULES]: [
    PREPARE,
    BASELINE,
    { ...BUILD, ...MODULE },
    { ...TESTS, ...MODULE },
    { ...FIXES, ...MODULE },
    step(RunStepKind.MODULE_GATE, ENGINE, { ...MODULE, ...REPAIRED, gate: StepGate.CHECKS }),
    GATE,
    step(RunStepKind.VERIFY, MEMBER, { ...REPAIRED, gate: StepGate.REVIEW, role: REVIEWER }),
    { ...REVIEW, each: StepEach.MEMBER },
    step(RunStepKind.QA, MEMBER, { ...REPAIRED, gate: StepGate.REVIEW, role: QA }),
    DECISION,
    PUBLISH
  ],
  /** The server asks GitHub itself. */
  [RunFlow.REPOSITORY]: [{ ...REPORT, actor: ENGINE }],
  [RunFlow.TASK]: [PREPARE, BASELINE, BUILD, TESTS, FIXES, GATE, REVIEW, DECISION, PUBLISH],
  [RunFlow.TRIAGE]: [{ ...REPORT, role: MemberRole.SPECIALIST }]
};

/** Whether a run of this flow ends with a change for the user to approve. */
export function makesChange(flow: RunFlow): boolean {
  return FLOWS[flow].some(({ kind }) => kind === RunStepKind.DECISION);
}

export function flowStep(flow: RunFlow, kind: RunStepKind): FlowStep | undefined {
  return FLOWS[flow].find((item) => item.kind === kind);
}
