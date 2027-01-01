import { FLOWS } from "@szumworks/shared/constants/flow";
import type { FlowContent, PlannedFlowStep } from "@szumworks/shared/schemas/flow";
import type { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { builtInContent, flowProblem, isOptionalStep } from "@szumworks/shared/utils/flow";

function withSteps(content: FlowContent, steps: Array<PlannedFlowStep>): FlowContent {
  return { ...content, steps };
}

/** The flow with a step one place up or down, or `null` where the server would refuse it. */
export function moveStep(flow: RunFlow, content: FlowContent, kind: RunStepKind, by: -1 | 1): FlowContent | null {
  const from = content.steps.findIndex((step) => step.kind === kind);
  const moved = content.steps[from];
  const other = content.steps[from + by];
  if (!(moved && other && isOptionalStep(kind))) return null;
  const steps = content.steps.with(from, other).with(from + by, moved);
  const next = withSteps(content, steps);
  return flowProblem(flow, next) === null ? next : null;
}

export function removeStep(content: FlowContent, kind: RunStepKind): FlowContent {
  return withSteps(
    content,
    content.steps.filter((step) => step.kind !== kind)
  );
}

/** Steps of the built-in flow that are not in this one. */
export function missingSteps(flow: RunFlow, { steps }: FlowContent): Array<RunStepKind> {
  return FLOWS[flow].map(({ kind }) => kind).filter((kind) => !steps.some((step) => step.kind === kind));
}

/** Puts a step back in the last place it is allowed in. */
export function addStep(flow: RunFlow, content: FlowContent, kind: RunStepKind): FlowContent {
  const step = builtInContent(flow).steps.find((item) => item.kind === kind);
  if (!step) return content;
  for (let place = content.steps.length; place > 0; place -= 1) {
    const next = withSteps(content, content.steps.toSpliced(place, 0, step));
    if (flowProblem(flow, next) === null) return next;
  }
  return content;
}

export function changeStep(content: FlowContent, kind: RunStepKind, patch: Partial<PlannedFlowStep>): FlowContent {
  return withSteps(
    content,
    content.steps.map((step) => (step.kind === kind ? { ...step, ...patch } : step))
  );
}
