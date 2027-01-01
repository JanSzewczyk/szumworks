import { FLOWS, OPTIONAL_STEPS, STEP_ROLES } from "@szumworks/shared/constants/flow";
import type { FlowContent } from "@szumworks/shared/schemas/flow";
import {
  type FlowOfRun,
  FlowProblem,
  type FlowStep,
  type RunFlow,
  RunStepKind,
  StepGate
} from "@szumworks/shared/types/flow";
import type { MemberRole } from "@szumworks/shared/types/team";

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
