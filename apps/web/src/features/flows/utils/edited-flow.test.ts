import { FLOWS } from "@szumworks/shared/constants/flow";
import type { EditedFlow, FlowContent } from "@szumworks/shared/schemas/flow";
import { RunFlow } from "@szumworks/shared/types/flow";
import { builtInContent } from "@szumworks/shared/utils/flow";
import { expect, test } from "vitest";

import { currentVersion, isChanged, stepsOfContent } from "./edited-flow";

const builtIn = builtInContent(RunFlow.TASK);
const withRounds: FlowContent = { ...builtIn, maxFixRounds: 3 };

/** Newest first. */
function saved(...contents: Array<FlowContent>): EditedFlow {
  const versions = contents.map((content, index) => ({
    content,
    createdAt: "2026-03-02T10:00:00.000Z",
    version: contents.length - index
  }));
  return { flow: RunFlow.TASK, versions: [...versions, { content: builtIn, createdAt: null, version: 0 }] };
}

test("a flow nobody has saved is not changed", () => {
  expect(isChanged(saved())).toBe(false);
});

test("a flow with other rounds of fixes is changed", () => {
  expect(isChanged(saved(withRounds))).toBe(true);
  expect(currentVersion(saved(withRounds)).version).toBe(1);
});

test("a flow with the built-in version restored is not changed", () => {
  expect(isChanged(saved(builtIn, withRounds))).toBe(false);
});

test("the built-in content has the built-in steps", () => {
  expect(stepsOfContent(RunFlow.TASK, builtIn)).toEqual(FLOWS.task);
});
