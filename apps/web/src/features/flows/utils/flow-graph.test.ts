import { FLOWS } from "@szumworks/shared/constants/flow";
import type { FlowContent } from "@szumworks/shared/schemas/flow";
import { type FlowStep, RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { builtInContent, flowProblem, isOptionalStep, isVerdictStep, stepsOf } from "@szumworks/shared/utils/flow";
import { expect, test } from "vitest";

import { changeStep, removeStep } from "./flow-edit";
import { type FlowGraphModel, flowGraph, type GraphItem, type GraphLine } from "./flow-graph";

const { BUILD, DECISION, FIXES, GATE, QA, RESEARCH, REVIEW, TESTS, VERIFY } = RunStepKind;

function item(graph: FlowGraphModel, id: string): GraphItem {
  const found = graph.items.find((other) => other.id === id);
  if (!found) throw new Error(`No item ${id}`);
  return found;
}

function returns(graph: FlowGraphModel): Array<Extract<GraphLine, { kind: "return" }>> {
  return graph.lines.filter((line) => line.kind === "return");
}

function idsOf(graph: FlowGraphModel, kind: GraphLine["kind"]): Array<string> {
  return graph.lines.filter((line) => line.kind === kind).map(({ id }) => id);
}

function frames(graph: FlowGraphModel): Array<string> {
  return graph.items.filter(({ type }) => type === "frame").map(({ id }) => id);
}

function contains(outer: GraphItem, inner: GraphItem): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

function overlap(a: GraphItem, b: GraphItem): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function overlaps({ items }: FlowGraphModel): Array<string> {
  return items.flatMap((a, index) =>
    items
      .slice(index + 1)
      .filter((b) => overlap(a, b) && !(a.type === "frame" && b.type === "step" && contains(a, b)))
      .map((b) => `${a.id} and ${b.id}`)
  );
}

/** Items that the ways back run through, other than what they join and the frame around the step they lead to. */
function crossed(graph: FlowGraphModel): Array<string> {
  return returns(graph).flatMap(({ id, source, target, turnX }) => {
    if (turnX === null) return [];
    const from = item(graph, source);
    const to = item(graph, target);
    const startY = from.y + from.height / 2;
    const endY = to.y + to.height / 2;
    return graph.items
      .filter((other) => other !== from && other !== to && !contains(other, to))
      .filter(({ height, width, x, y }) => {
        const isOnTheWayUp = x < turnX && turnX < x + width && y < startY && endY < y + height;
        const isOnTheWayOut = y < startY && startY < y + height && from.x + from.width <= x && x < turnX;
        return isOnTheWayUp || isOnTheWayOut;
      })
      .map((other) => `${id} through ${other.id}`);
  });
}

/** The steps in the order the forward lines lead through them; steps of one frame without lines come together. */
function wayForward(graph: FlowGraphModel): Array<string> {
  const way: Array<string> = [];
  let at = "start";
  while (at !== "end") {
    const next = graph.lines.find((line) => line.kind === "forward" && line.source === at);
    if (!next || way.length > graph.items.length) throw new Error(`The way forward breaks at ${at}`);
    at = next.target;
    const frame = graph.items.find((other) => other.id === at && other.type === "frame");
    if (!frame) {
      way.push(at);
      continue;
    }
    const members = graph.items.filter((other) => other.type === "step" && contains(frame, other));
    const column = members.filter((member) => member.type === "step" && !member.step.isRepair);
    way.push(...column.map(({ id }) => id));
  }
  return way.filter((id) => id !== "end");
}

function expectSound(graph: FlowGraphModel, steps: ReadonlyArray<FlowStep>): void {
  const ids = graph.items.map(({ id }) => id);
  const lineIds = graph.lines.map(({ id }) => id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(new Set(lineIds).size).toBe(lineIds.length);
  expect(graph.lines.filter(({ source, target }) => !(ids.includes(source) && ids.includes(target)))).toEqual([]);
  expect(graph.items.filter((step) => step.type === "step").map(({ id }) => id)).toHaveLength(steps.length);
  expect(graph.items.filter((other) => other.x < 0 || other.y < 0)).toEqual([]);
  expect(Math.max(...graph.items.map(({ width, x }) => x + width))).toBeLessThanOrEqual(graph.width);
  expect(Math.max(...graph.items.map(({ height, y }) => y + height))).toBe(graph.height);
  expect(overlaps(graph)).toEqual([]);
  expect(crossed(graph)).toEqual([]);
  expect(wayForward(graph)).toEqual(steps.filter((step) => !step.isRepair).map(({ kind }) => kind));
  expect(withoutWayBack(graph, steps)).toEqual([]);
}

/** Gates from which nothing leads to where the flow says, neither from the step nor from a frame around it. */
function withoutWayBack(graph: FlowGraphModel, steps: ReadonlyArray<FlowStep>): Array<RunStepKind> {
  return steps
    .filter(({ gate, kind, returnsTo }) => {
      if (gate === null || returnsTo === kind) return false;
      const target = returnsTo ?? `stop-${kind}`;
      const step = item(graph, kind);
      return !returns(graph).some(
        (line) => line.target === target && (line.source === kind || contains(item(graph, line.source), step))
      );
    })
    .map(({ kind }) => kind);
}

/** An edited flow the server would accept. */
function edited(flow: RunFlow, edit: (content: FlowContent) => FlowContent): ReadonlyArray<FlowStep> {
  const content = edit(builtInContent(flow));
  expect(flowProblem(flow, content)).toBeNull();
  return stepsOf({ flow, flowPlan: { ...content, version: 2 } });
}

test.each(Object.values(RunFlow))("draws %s whole, without overlaps and with a way back from every gate", (flow) => {
  expectSound(flowGraph(FLOWS[flow]), FLOWS[flow]);
});

test.each([RunFlow.FEATURE, RunFlow.MODULES, RunFlow.TASK, RunFlow.DEPENDENCIES])(
  "draws %s with any of its optional steps taken out or turned into advice",
  (flow) => {
    const optional = FLOWS[flow].map(({ kind }) => kind).filter(isOptionalStep);
    let contents = [builtInContent(flow)];
    for (const kind of optional) {
      contents = contents.flatMap((content) => [
        content,
        removeStep(content, kind),
        ...(isVerdictStep(flow, kind) ? [changeStep(content, kind, { isBlocking: false })] : [])
      ]);
    }
    for (const content of contents) {
      const steps = edited(flow, () => content);
      expectSound(flowGraph(steps), steps);
    }
  }
);

test("a task goes down one column and comes back through the repair step beside the gate", () => {
  const graph = flowGraph(FLOWS[RunFlow.TASK]);
  expect(frames(graph)).toEqual([]);
  expect(wayForward(graph)).toEqual(["prepare", "baseline", "build", "tests", "gate", "review", "decision", "publish"]);
  expect(item(graph, FIXES)).toMatchObject({ x: 416, y: item(graph, GATE).y });
  expect(graph.lines).toContainEqual({
    id: "fixes>gate",
    kind: "forward",
    source: "fixes",
    sourceSide: "top",
    target: "gate",
    targetSide: "top"
  });
  expect(returns(graph)).toMatchObject([
    { id: "baseline>stop-baseline", isBranch: false, sourceSide: "right", targetSide: "left", turnX: null },
    { id: "gate>fixes", isBranch: false, sourceSide: "right", targetSide: "left", turnX: null },
    { id: "review>fixes", isBranch: true, sourceSide: "right", targetSide: "bottom", turnX: 560 },
    { id: "decision>fixes", isBranch: false, sourceSide: "right", targetSide: "bottom", turnX: 560 }
  ]);
});

test("a change in several modules has a frame for the modules and one for the verdicts", () => {
  const graph = flowGraph(FLOWS[RunFlow.MODULES]);
  expect(frames(graph)).toEqual(["modules-build", "verdicts-verify"]);
  const [modules, verdicts] = [item(graph, "modules-build"), item(graph, "verdicts-verify")];
  const steps = graph.items.filter(({ type }) => type === "step");
  expect(steps.filter((step) => contains(modules, step)).map(({ id }) => id)).toEqual([
    "build",
    "tests",
    "module-gate",
    "fixes"
  ]);
  expect(steps.filter((step) => contains(verdicts, step)).map(({ id }) => id)).toEqual(["verify", "review", "qa"]);
  expect(idsOf(graph, "forward")).toEqual([
    "start>prepare",
    "prepare>baseline",
    "baseline>modules-build",
    "build>tests",
    "tests>module-gate",
    "modules-build>gate",
    "gate>verdicts-verify",
    "verify>review",
    "review>qa",
    "verdicts-verify>decision",
    "decision>publish",
    "publish>end",
    "fixes>module-gate"
  ]);
  expect(idsOf(graph, "return")).toEqual([
    "baseline>stop-baseline",
    "module-gate>fixes",
    "gate>fixes",
    "verdicts-verify>fixes",
    "decision>fixes"
  ]);
});

test("the way forward is one straight line, also through a frame that is wider than it", () => {
  const graph = flowGraph(FLOWS[RunFlow.MODULES]);
  for (const id of ["start", "prepare", BUILD, VERIFY, "end"]) {
    const { width, x } = item(graph, id);
    expect(x + width / 2).toBe(graph.columnX);
  }
});

test("a feature goes back to its documents on the right, and a document that repeats itself has no line", () => {
  const graph = flowGraph(FLOWS[RunFlow.FEATURE]);
  expect(returns(graph)).toMatchObject([
    { id: "spec-approval>specification", isBranch: false, targetSide: "right", turnX: 336 },
    { id: "plan-review>plan", isBranch: true, targetSide: "right", turnX: 336 },
    { id: "plan-approval>plan", isBranch: true, targetSide: "right", turnX: 336 },
    { id: "split>plan", isBranch: false, targetSide: "right", turnX: 336 }
  ]);
});

test("an update that changes nothing ends early beside the step that found it out", () => {
  const graph = flowGraph(FLOWS[RunFlow.DEPENDENCIES]);
  expect(idsOf(graph, "exit")).toEqual(["build>unchanged-build"]);
  const [build, mark] = [item(graph, BUILD), item(graph, "unchanged-build")];
  expect(mark.y + mark.height / 2).toBe(build.y + build.height / 2);
  expect(mark.x).toBeGreaterThan(build.x + build.width);
});

test("a task without its optional steps goes from the gate to the user's decision", () => {
  const graph = flowGraph(edited(RunFlow.TASK, (content) => removeStep(removeStep(content, TESTS), REVIEW)));
  expect(wayForward(graph)).toEqual(["prepare", "baseline", "build", "gate", "decision", "publish"]);
  expect(idsOf(graph, "return")).toEqual(["baseline>stop-baseline", "gate>fixes", "decision>fixes"]);
});

test("advice sends nothing back and parts the verdicts around it", () => {
  const graph = flowGraph(edited(RunFlow.MODULES, (content) => changeStep(content, REVIEW, { isBlocking: false })));
  expect(frames(graph)).toEqual(["modules-build"]);
  expect(idsOf(graph, "return").slice(-3)).toEqual(["verify>fixes", "qa>fixes", "decision>fixes"]);
});

test("a single verdict has no frame", () => {
  const graph = flowGraph(edited(RunFlow.MODULES, (content) => removeStep(removeStep(content, VERIFY), QA)));
  expect(frames(graph)).toEqual(["modules-build"]);
  expect(idsOf(graph, "return")).toContain("review>fixes");
});

test("steps that run at the same time stand side by side, without lines between them", () => {
  const steps = FLOWS[RunFlow.MODULES];
  const graph = flowGraph(steps, [[VERIFY, REVIEW, QA]]);
  expectSound(graph, steps);
  expect(frames(graph)).toEqual(["modules-build", "parallel-verify"]);
  const frame = item(graph, "parallel-verify");
  expect(frame).toMatchObject({ height: 148, width: 712 });
  expect(frame.x + frame.width / 2).toBe(graph.columnX);
  const members = [VERIFY, REVIEW, QA].map((kind) => item(graph, kind));
  expect(members.map(({ height, width, x, y }) => [x - frame.x, y - frame.y, width, height])).toEqual([
    [20, 36, 216, 92],
    [248, 36, 216, 92],
    [476, 36, 216, 92]
  ]);
  const touching = graph.lines.filter(({ source, target }) =>
    [VERIFY, REVIEW, QA].some((kind) => kind === source || kind === target)
  );
  expect(touching).toEqual([]);
  expect(graph.lines.filter(({ source }) => source === frame.id).map(({ id }) => id)).toEqual([
    "parallel-verify>decision",
    "parallel-verify>fixes"
  ]);
  expect(returns(graph).find(({ source }) => source === frame.id)?.turnX).toBe(frame.x + frame.width + 60);
});

test.each([
  { atOnce: [VERIFY, REVIEW, QA, DECISION], flow: RunFlow.MODULES, name: "a wide group passed by the way back" },
  { atOnce: [GATE, REVIEW, DECISION], flow: RunFlow.TASK, name: "a group beside the repair step" },
  {
    atOnce: [RunStepKind.PLAN_REVIEW, RunStepKind.PLAN_APPROVAL],
    flow: RunFlow.FEATURE,
    name: "a group without a lane"
  },
  { atOnce: [RESEARCH, RunStepKind.QUESTIONS], flow: RunFlow.FEATURE, name: "a group without a gate" }
])("keeps clear of $name", ({ atOnce, flow }) => {
  const graph = flowGraph(FLOWS[flow], [atOnce]);
  expect(frames(graph)).toContain(`parallel-${atOnce[0]}`);
  expectSound(graph, FLOWS[flow]);
});

test("a group that is left with one step is no group", () => {
  const steps = edited(RunFlow.MODULES, (content) => removeStep(content, QA));
  expect(flowGraph(steps, [[REVIEW, QA]])).toEqual(flowGraph(steps));
});

test("a group does not break up the steps repeated for each module", () => {
  const steps = FLOWS[RunFlow.MODULES];
  expect(flowGraph(steps, [[BUILD, TESTS]])).toEqual(flowGraph(steps));
});

test("a flow with nothing in it goes straight to its end", () => {
  expect(idsOf(flowGraph([]), "forward")).toEqual(["start>end"]);
});

test("lines of the same way back meet at one place", () => {
  const graph = flowGraph(FLOWS[RunFlow.MODULES]);
  const turns = returns(graph).filter(({ turnX }) => turnX !== null);
  const fixes = item(graph, FIXES);
  expect(new Set(turns.map(({ turnX }) => turnX))).toEqual(new Set([fixes.x + fixes.width / 2]));
  expect(turns.filter(({ isBranch }) => !isBranch).map(({ source }) => source)).toEqual([DECISION]);
});
