import { RoutineKind } from "@szumworks/shared/routine";
import { MemberRole } from "@szumworks/shared/team";
import i18next from "i18next";
import { z } from "zod";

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

/** What the user may change about a step. Everything else about it comes from the built-in flow. */
export const PlannedFlowStepSchema = z.strictObject({
  /** Whether a verdict can send the change back. One that cannot is only shown to the user. */
  isBlocking: z.boolean(),
  kind: z.enum(RunStepKind),
  role: z.enum(MemberRole).nullable()
});

export type PlannedFlowStep = z.infer<typeof PlannedFlowStepSchema>;

export const MAX_FLOW_ROUNDS = 10;

const roundsError = { error: () => i18next.t("validation:factoryRounds") };

/** A flow as the user has set it. */
export const FlowContentSchema = z.strictObject({
  /** `null` follows the limit of the whole factory. */
  maxFixRounds: z.number(roundsError).int(roundsError).min(0, roundsError).max(MAX_FLOW_ROUNDS, roundsError).nullable(),
  steps: z.array(PlannedFlowStepSchema)
});

export type FlowContent = z.infer<typeof FlowContentSchema>;

/** The version a run started with and keeps. */
export const FlowPlanSchema = FlowContentSchema.extend({ version: z.number().int() });

export type FlowPlan = z.infer<typeof FlowPlanSchema>;

/** What decides about the steps of a run. Without a plan it goes through the built-in flow. */
export type FlowOfRun = { flow: RunFlow; flowPlan?: FlowPlan | null | undefined };

/** Steps the user may take out, and after which fixed steps each of them may stand. */
const OPTIONAL_STEPS: Partial<Record<RunStepKind, ReadonlyArray<RunStepKind>>> = {
  [RunStepKind.PLAN_REVIEW]: [RunStepKind.PLAN],
  [RunStepKind.QA]: [RunStepKind.GATE],
  [RunStepKind.RESEARCH]: [RunStepKind.SPEC_APPROVAL],
  [RunStepKind.REVIEW]: [RunStepKind.GATE],
  [RunStepKind.TESTS]: [RunStepKind.BASELINE, RunStepKind.BUILD],
  [RunStepKind.VERIFY]: [RunStepKind.GATE]
};

/** Who may do a step. Nobody who can edit code judges it. The first one is the built-in choice. */
const STEP_ROLES: Partial<Record<RunStepKind, ReadonlyArray<MemberRole>>> = {
  [RunStepKind.PLAN_REVIEW]: [ARCHITECT, REVIEWER],
  [RunStepKind.REVIEW]: [REVIEWER, ARCHITECT, QA],
  [RunStepKind.TESTS]: [TESTER, DEVELOPER],
  [RunStepKind.VERIFY]: [REVIEWER, ARCHITECT, QA]
};

export function isOptionalStep(kind: RunStepKind): boolean {
  return OPTIONAL_STEPS[kind] !== undefined;
}

/** Roles to choose from, or only the one the step has. */
export function rolesFor({ kind, role }: Pick<FlowStep, "kind" | "role">): ReadonlyArray<MemberRole> {
  return STEP_ROLES[kind] ?? (role === null ? [] : [role]);
}

/** Flows with something to change in them. The others only look into something and report. */
export function isEditableFlow(flow: RunFlow): boolean {
  return FLOWS[flow].some((item) => isOptionalStep(item.kind));
}

/** A member's verdict, whether or not it can send anything back. */
export function isVerdictStep(flow: RunFlow, kind: RunStepKind): boolean {
  return FLOWS[flow].some((item) => item.kind === kind && item.gate === StepGate.REVIEW);
}

/** The built-in flow in the form the user edits. */
export function builtInContent(flow: RunFlow): FlowContent {
  return {
    maxFixRounds: null,
    steps: FLOWS[flow].map(({ kind, role }) => ({ isBlocking: isVerdictStep(flow, kind), kind, role }))
  };
}

/** Compared by what it says, not by the version it is saved as. */
export function isSameContent(a: FlowContent, b: FlowContent): boolean {
  function textOf({ maxFixRounds, steps }: FlowContent): string {
    return JSON.stringify([maxFixRounds, steps.map(({ isBlocking, kind, role }) => [kind, role, isBlocking])]);
  }
  return textOf(a) === textOf(b);
}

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

/**
 * What is wrong with an edited flow, with the step it is about. Everything that is not optional has to be there and in
 * the built-in order: the gate, the user's decision and the publishing. The check of the changed files belongs to
 * every step that writes and is no step of its own, so there is nothing to take out.
 */
export function flowProblem(
  flow: RunFlow,
  { steps }: FlowContent
): { problem: FlowProblem; kind: RunStepKind | null } | null {
  if (!isEditableFlow(flow)) return { kind: null, problem: FlowProblem.FIXED };
  const known = new Map(FLOWS[flow].map((item) => [item.kind, item]));
  const kinds = steps.map(({ kind }) => kind);
  const unknown = kinds.find((kind) => !known.has(kind));
  if (unknown) return { kind: unknown, problem: FlowProblem.UNKNOWN };
  const repeated = kinds.find((kind, index) => kinds.indexOf(kind) !== index);
  if (repeated) return { kind: repeated, problem: FlowProblem.REPEATED };
  const fixed = [...known.keys()].filter((kind) => !isOptionalStep(kind));
  const removed = fixed.find((kind) => !kinds.includes(kind));
  if (removed) return { kind: removed, problem: FlowProblem.REMOVED };
  const moved = kinds.filter((kind) => !isOptionalStep(kind)).find((kind, index) => kind !== fixed[index]);
  if (moved) return { kind: moved, problem: FlowProblem.ORDER };
  for (const [index, { isBlocking, kind, role }] of steps.entries()) {
    const places = OPTIONAL_STEPS[kind];
    const before = kinds.slice(0, index).findLast((item) => !isOptionalStep(item));
    if (places && !(before && places.includes(before))) return { kind, problem: FlowProblem.PLACE };
    const item = known.get(kind);
    if (item && !(role === item.role || (role !== null && rolesFor(item).includes(role)))) {
      return { kind, problem: FlowProblem.ROLE };
    }
    if (isBlocking && !isVerdictStep(flow, kind)) return { kind, problem: FlowProblem.VERDICT };
  }
  return null;
}

/** The steps of a run in their order: the built-in ones with what the user has changed about them. */
export function stepsOf({ flow, flowPlan }: FlowOfRun): ReadonlyArray<FlowStep> {
  if (!flowPlan) return FLOWS[flow];
  return flowPlan.steps.flatMap(({ isBlocking, kind, role }) => {
    const known = FLOWS[flow].find((item) => item.kind === kind);
    if (!known) return [];
    const isAdvice = known.gate === StepGate.REVIEW && !isBlocking;
    return [{ ...known, role, ...(isAdvice ? { gate: null, returnsTo: null } : {}) }];
  });
}

/** Whether a run of this flow ends with a change for the user to approve. No edit can take the decision out. */
export function makesChange(flow: RunFlow): boolean {
  return FLOWS[flow].some(({ kind }) => kind === RunStepKind.DECISION);
}

export function flowStep(run: FlowOfRun, kind: RunStepKind): FlowStep | undefined {
  return stepsOf(run).find((item) => item.kind === kind);
}

export const FlowVersionSchema = z.object({
  content: FlowContentSchema,
  /** `null` for the one the app came with. */
  createdAt: z.iso.datetime().nullable(),
  version: z.number().int()
});

export type FlowVersion = z.infer<typeof FlowVersionSchema>;

/** A flow with everything it has ever been. The first version is the one in use. */
export const EditedFlowSchema = z.object({ flow: z.enum(RunFlow), versions: z.array(FlowVersionSchema).min(1) });

export type EditedFlow = z.infer<typeof EditedFlowSchema>;

/** Saving over a version someone else has made meanwhile is refused. */
export const FlowInputSchema = z.strictObject({ basedOn: z.number().int(), content: FlowContentSchema });

export type FlowInput = z.infer<typeof FlowInputSchema>;
