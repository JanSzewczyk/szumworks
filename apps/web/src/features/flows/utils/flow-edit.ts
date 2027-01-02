import { FLOWS } from "@szumworks/shared/constants/flow";
import type { FlowContent, PlannedFlowStep } from "@szumworks/shared/schemas/flow";
import type { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { builtInContent, flowProblem, isOptionalStep } from "@szumworks/shared/utils/flow";

/** Between two steps of the way forward, with every step that may stand there and the flow it would give. */
export type StepPlace = {
  after: RunStepKind;
  /** `null` at the end of the flow. */
  before: RunStepKind | null;
  options: Array<{ kind: RunStepKind; content: FlowContent }>;
};

function withSteps(content: FlowContent, steps: Array<PlannedFlowStep>): FlowContent {
  return { ...content, steps };
}

/** Without the repair step: it stands aside on the graph, so a place before it and one after it look the same. */
function wayForward(flow: RunFlow, steps: ReadonlyArray<PlannedFlowStep>): Array<RunStepKind> {
  const repairs = FLOWS[flow].filter(({ isRepair }) => isRepair).map(({ kind }) => kind);
  return steps.map(({ kind }) => kind).filter((kind) => !repairs.includes(kind));
}

/** The step that comes before this one on the way forward. */
export function stepBefore(flow: RunFlow, { steps }: FlowContent, kind: RunStepKind): RunStepKind | undefined {
  const way = wayForward(flow, steps);
  return way[way.indexOf(kind) - 1];
}

/**
 * Where the offered steps may be added. Nothing stands before the first step. Each place is one place of the graph,
 * whatever number of positions in the list of steps it covers.
 */
export function stepPlaces(
  flow: RunFlow,
  content: FlowContent,
  offered: ReadonlyArray<PlannedFlowStep>
): Array<StepPlace> {
  const places: Array<StepPlace> = [];
  for (let index = 1; index <= content.steps.length; index += 1) {
    const after = wayForward(flow, content.steps.slice(0, index)).at(-1);
    const [before = null] = wayForward(flow, content.steps.slice(index));
    if (!after) continue;
    const known = places.find((place) => place.after === after);
    const options = offered
      .filter(({ kind }) => !known?.options.some((option) => option.kind === kind))
      .map((step) => ({ content: withSteps(content, content.steps.toSpliced(index, 0, step)), kind: step.kind }))
      .filter((option) => flowProblem(flow, option.content) === null);
    if (known) known.options.push(...options);
    else if (options.length > 0) places.push({ after, before, options });
  }
  return places;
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
export function missingSteps(flow: RunFlow, { steps }: FlowContent): Array<PlannedFlowStep> {
  return builtInContent(flow).steps.filter(({ kind }) => !steps.some((step) => step.kind === kind));
}

/** Puts a step in the last place it is allowed in. */
export function addStep(flow: RunFlow, content: FlowContent, step: PlannedFlowStep): FlowContent {
  return stepPlaces(flow, content, [step]).at(-1)?.options[0]?.content ?? content;
}

export function changeStep(content: FlowContent, kind: RunStepKind, patch: Partial<PlannedFlowStep>): FlowContent {
  return withSteps(
    content,
    content.steps.map((step) => (step.kind === kind ? { ...step, ...patch } : step))
  );
}
