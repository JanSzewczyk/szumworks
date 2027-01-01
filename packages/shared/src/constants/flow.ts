import { type FlowStep, RunFlow, RunStepKind, StepActor, StepEach, StepGate } from "@szumworks/shared/types/flow";
import { MemberRole } from "@szumworks/shared/types/team";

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

/** New versions are proved by the project's own checks; there is no new behaviour to write tests for. */
const UPDATE: ReadonlyArray<FlowStep> = [
  PREPARE,
  BASELINE,
  { ...BUILD, endsUnchanged: true },
  FIXES,
  GATE,
  REVIEW,
  DECISION,
  PUBLISH
];

/**
 * The flows the app comes with. What the user changes is kept as a list of these steps, and `stepsOf` puts the two
 * together for the engine, the Flows page and the statistics alike. Nothing else says what comes after what.
 */
export const FLOWS: Record<RunFlow, ReadonlyArray<FlowStep>> = {
  [RunFlow.COVERAGE]: [PREPARE, { ...REPORT, role: TESTER }],
  [RunFlow.DEAD_CODE]: [PREPARE, { ...REPORT, role: REVIEWER }],
  [RunFlow.DEPENDENCIES]: UPDATE,
  [RunFlow.DEV_TOOLS]: UPDATE,
  [RunFlow.DISCOVERY]: [PREPARE, { ...REPORT, role: MemberRole.SPECIALIST }],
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

export const MAX_FLOW_ROUNDS = 10;

/** Steps the user may take out, and after which fixed steps each of them may stand. */
export const OPTIONAL_STEPS: Partial<Record<RunStepKind, ReadonlyArray<RunStepKind>>> = {
  [RunStepKind.PLAN_REVIEW]: [RunStepKind.PLAN],
  [RunStepKind.QA]: [RunStepKind.GATE],
  [RunStepKind.RESEARCH]: [RunStepKind.SPEC_APPROVAL],
  [RunStepKind.REVIEW]: [RunStepKind.GATE],
  [RunStepKind.TESTS]: [RunStepKind.BASELINE, RunStepKind.BUILD],
  [RunStepKind.VERIFY]: [RunStepKind.GATE]
};

/** Who may do a step. Nobody who can edit code judges it. The first one is the built-in choice. */
export const STEP_ROLES: Partial<Record<RunStepKind, ReadonlyArray<MemberRole>>> = {
  [RunStepKind.PLAN_REVIEW]: [ARCHITECT, REVIEWER],
  [RunStepKind.REVIEW]: [REVIEWER, ARCHITECT, QA],
  [RunStepKind.TESTS]: [TESTER, DEVELOPER],
  [RunStepKind.VERIFY]: [REVIEWER, ARCHITECT, QA]
};
