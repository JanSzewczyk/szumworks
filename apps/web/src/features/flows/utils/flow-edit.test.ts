import type { FlowContent } from "@szumworks/shared/schemas/flow";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { builtInContent, flowProblem, isEditableFlow, isOptionalStep } from "@szumworks/shared/utils/flow";
import { expect, test } from "vitest";

import { stepsOfContent } from "./edited-flow";
import { addStep, missingSteps, moveStep, removeStep, stepBefore, stepPlaces } from "./flow-edit";
import { flowGraph } from "./flow-graph";

const { BASELINE, BUILD, DECISION, GATE, PUBLISH, QA, REVIEW, TESTS, VERIFY } = RunStepKind;

const MODULES = builtInContent(RunFlow.MODULES);
const TASK = builtInContent(RunFlow.TASK);

const EDITABLE = Object.values(RunFlow).filter((flow) => isEditableFlow(flow));

function without(content: FlowContent, kinds: ReadonlyArray<RunStepKind>): FlowContent {
  return kinds.reduce(removeStep, content);
}

/** The flow without each set of its optional steps, the whole one included. */
function variants(flow: RunFlow): Array<FlowContent> {
  const content = builtInContent(flow);
  return content.steps
    .map(({ kind }) => kind)
    .filter((kind) => isOptionalStep(kind))
    .reduce<Array<FlowContent>>((all, kind) => [...all, ...all.map((item) => removeStep(item, kind))], [content]);
}

/** Every order of the steps that moving them one by one can give. */
function orders(flow: RunFlow, content: FlowContent): Array<FlowContent> {
  const found = new Map([[JSON.stringify(content), content]]);
  for (const item of found.values()) {
    for (const { next } of moves(flow, item)) found.set(JSON.stringify(next), next);
  }
  return [...found.values()];
}

function moves(flow: RunFlow, content: FlowContent): Array<{ kind: RunStepKind; next: FlowContent }> {
  return content.steps.flatMap(({ kind }) =>
    ([-1, 1] as const).flatMap((by) => {
      const next = moveStep(flow, content, kind, by);
      return next ? [{ kind, next }] : [];
    })
  );
}

function placesOf(flow: RunFlow, content: FlowContent) {
  return stepPlaces(flow, content, missingSteps(flow, content));
}

/** The places as text: what stands before, what comes after and what can be added. */
function named(flow: RunFlow, content: FlowContent): Array<[RunStepKind, RunStepKind | null, Array<RunStepKind>]> {
  return placesOf(flow, content).map(({ after, before, options }) => [after, before, options.map(({ kind }) => kind)]);
}

test("moves a check past another one, and never past the gate or the user's decision", () => {
  const moved = moveStep(RunFlow.MODULES, MODULES, QA, -1);
  expect(moved?.steps.map(({ kind }) => kind).slice(-5)).toEqual([VERIFY, QA, REVIEW, DECISION, PUBLISH]);
  expect(moveStep(RunFlow.MODULES, MODULES, QA, 1)).toBeNull();
  expect(moveStep(RunFlow.MODULES, MODULES, VERIFY, -1)).toBeNull();
  expect(moveStep(RunFlow.MODULES, MODULES, GATE, 1)).toBeNull();
});

test("five flows can be edited", () => {
  expect(EDITABLE.toSorted()).toEqual(["dependencies", "dev-tools", "feature", "modules", "task"]);
});

test.each(EDITABLE)("there is nothing to add to an unedited %s", (flow) => {
  expect(placesOf(flow, builtInContent(flow))).toEqual([]);
});

test.each(EDITABLE)("whatever is taken out of %s can be put back", (flow) => {
  const edited = variants(flow).slice(1);
  expect(edited).not.toEqual([]);
  for (const content of edited.flatMap((item) => orders(flow, item))) {
    const missing = missingSteps(flow, content);
    const options = placesOf(flow, content).flatMap((place) => place.options);
    expect(new Set(options.map(({ kind }) => kind))).toEqual(new Set(missing.map(({ kind }) => kind)));
    for (const option of options) {
      expect(flowProblem(flow, option.content)).toBeNull();
      expect(option.content.steps).toHaveLength(content.steps.length + 1);
    }
    for (const step of missing) {
      const back = addStep(flow, content, step);
      expect(flowProblem(flow, back)).toBeNull();
      expect(back.steps).toContainEqual(step);
    }
  }
});

test.each(EDITABLE)("every place of %s is a way of its own on the graph", (flow) => {
  for (const content of variants(flow).flatMap((item) => orders(flow, item))) {
    const { ways } = flowGraph(stepsOfContent(flow, content));
    const places = placesOf(flow, content);
    const found = places.map(({ before }) => ways.filter((way) => way.before === before));
    expect(found.every((way) => way.length === 1)).toBe(true);
    expect(new Set(found.flat().map(({ y }) => y)).size).toBe(places.length);
  }
});

test.each(EDITABLE)("a step taken out of %s leaves a place where it stood", (flow) => {
  for (const content of variants(flow).flatMap((item) => orders(flow, item))) {
    for (const { kind } of content.steps.filter((step) => isOptionalStep(step.kind))) {
      const place = placesOf(flow, removeStep(content, kind)).find(
        ({ after }) => after === stepBefore(flow, content, kind)
      );
      expect(place?.options.map((option) => option.kind)).toContain(kind);
    }
  }
});

/** A step that only passed the repair step would look like a button that does nothing. */
test.each(EDITABLE)("every move in %s can be seen on the graph", (flow) => {
  for (const content of variants(flow).flatMap((item) => orders(flow, item))) {
    for (const { kind, next } of moves(flow, content)) {
      expect(stepBefore(flow, next, kind)).not.toBe(stepBefore(flow, content, kind));
    }
  }
});

test("offers only what is allowed in a place", () => {
  expect(named(RunFlow.TASK, without(TASK, [TESTS, REVIEW]))).toEqual([
    [BASELINE, BUILD, [TESTS]],
    [BUILD, GATE, [TESTS]],
    [GATE, DECISION, [REVIEW]]
  ]);
  expect(named(RunFlow.MODULES, without(MODULES, [VERIFY, QA]))).toEqual([
    [GATE, REVIEW, [VERIFY, QA]],
    [REVIEW, DECISION, [VERIFY, QA]]
  ]);
});

test("finds places for steps it is given, not for those that are missing", () => {
  const [tests] = TASK.steps.filter(({ kind }) => kind === TESTS);
  expect(stepPlaces(RunFlow.TASK, without(TASK, [TESTS, REVIEW]), tests ? [tests] : [])).toHaveLength(2);
  expect(stepPlaces(RunFlow.TASK, without(TASK, [TESTS]), [])).toEqual([]);
});
