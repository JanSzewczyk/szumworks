import { FLOWS } from "@szumworks/shared/constants/flow";
import { RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { builtInContent, flowProblem } from "@szumworks/shared/utils/flow";
import { expect, test } from "vitest";

import { addStep, missingSteps, moveStep, removeStep } from "./flow-edit";

const MODULES = builtInContent(RunFlow.MODULES);

test("moves a check past another one, and never past the gate or the user's decision", () => {
  const moved = moveStep(RunFlow.MODULES, MODULES, RunStepKind.QA, -1);
  expect(moved?.steps.map(({ kind }) => kind).slice(-5)).toEqual([
    RunStepKind.VERIFY,
    RunStepKind.QA,
    RunStepKind.REVIEW,
    RunStepKind.DECISION,
    RunStepKind.PUBLISH
  ]);
  expect(moveStep(RunFlow.MODULES, MODULES, RunStepKind.QA, 1)).toBeNull();
  expect(moveStep(RunFlow.MODULES, MODULES, RunStepKind.VERIFY, -1)).toBeNull();
  expect(moveStep(RunFlow.MODULES, MODULES, RunStepKind.GATE, 1)).toBeNull();
});

test.each([RunFlow.FEATURE, RunFlow.MODULES, RunFlow.TASK, RunFlow.DEPENDENCIES])(
  "every optional step of %s can be taken out and put back",
  (flow) => {
    const content = builtInContent(flow);
    for (const { kind } of FLOWS[flow]) {
      const without = removeStep(content, kind);
      if (flowProblem(flow, without) !== null) continue;
      expect(missingSteps(flow, without)).toEqual([kind]);
      const back = addStep(flow, without, kind);
      expect(missingSteps(flow, back)).toEqual([]);
      expect(flowProblem(flow, back)).toBeNull();
    }
  }
);
