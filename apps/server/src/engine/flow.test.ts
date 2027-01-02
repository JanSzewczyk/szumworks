import { FailureCode, RunFlow, RunStepStatus } from "@szumworks/shared/run";
import { expect, test } from "vitest";
import { type FlowStep, nextStep } from "#engine/flow";

const FAILURE = { code: FailureCode.TURN_LIMIT, detail: "" };

function step(kind: FlowStep["kind"], status: FlowStep["status"] = "passed", round = 0): FlowStep {
  return { changedFiles: ["src/a.ts"], failure: null, kind, round, status };
}

function planned(steps: Array<FlowStep>, flow: RunFlow = RunFlow.TASK, maxFixRounds = 2) {
  return nextStep(steps, { flow, maxFixRounds });
}

const BUILT = [step("prepare"), step("baseline"), step("build"), step("tests")];

test("goes through the steps in order when everything passes", () => {
  const done: Array<FlowStep> = [];
  for (let count = 0; count < 8; count += 1) {
    const next = planned(done);
    if (next) done.push(step(next.kind));
  }

  expect(done.map((item) => item.kind)).toEqual([
    "prepare",
    "baseline",
    "build",
    "tests",
    "gate",
    "review",
    "decision",
    "publish"
  ]);
});

test("a red gate goes to fixes without a review, and to the user after two rounds", () => {
  const first = [...BUILT, step("gate", "failed")];
  const second = [...first, step("fixes", "passed", 1), step("gate", "failed", 1)];
  const third = [...second, step("fixes", "passed", 2), step("gate", "failed", 2)];

  expect(planned(first)).toEqual({ kind: "fixes", round: 1 });
  expect(planned(second)).toEqual({ kind: "fixes", round: 2 });
  expect(planned(third)).toEqual({ kind: "decision", round: 2 });
});

test("rounds after a red gate and after a review count together", () => {
  const steps = [...BUILT, step("gate", "failed"), step("fixes", "passed", 1), step("gate", "passed", 1)];
  const reviewed = [...steps, step("review", "failed", 1), step("fixes", "passed", 2), step("gate", "passed", 2)];

  expect(planned([...steps, step("review", "failed", 1)])).toEqual({ kind: "fixes", round: 2 });
  expect(planned([...reviewed, step("review", "failed", 2)])).toEqual({ kind: "decision", round: 2 });
});

test("a note of the user opens new rounds of fixes", () => {
  const steps = [
    ...BUILT,
    step("gate", "failed"),
    step("fixes", "passed", 1),
    step("gate", "failed", 1),
    step("fixes", "passed", 2),
    step("gate", "failed", 2),
    step("decision", "failed", 2)
  ];

  expect(planned(steps)).toEqual({ kind: "fixes", round: 3 });
  expect(planned([...steps, step("fixes", "passed", 3), step("gate", "failed", 3)])).toEqual({
    kind: "fixes",
    round: 4
  });
});

test("fixes that changed nothing go straight to the user", () => {
  const fixes = { ...step("fixes", "passed", 1), changedFiles: [] };

  expect(planned([...BUILT, step("gate", "failed"), fixes])).toEqual({ kind: "decision", round: 1 });
});

test.each(["prepare", "build", "tests", "gate", "review", "fixes", "publish"] as const)(
  "an interrupted %s is planned once more",
  (kind) => {
    expect(planned([step(kind, RunStepStatus.INTERRUPTED, 1)])).toEqual({ kind, round: 1 });
  }
);

test("a step that failed on a limit is repeated, and a red baseline starts from a new branch", () => {
  expect(planned([{ ...step("review", "failed"), failure: FAILURE }])).toEqual({ kind: "review", round: 0 });
  expect(planned([step("prepare"), { ...step("baseline", "failed"), failure: FAILURE }])).toEqual({
    kind: "prepare",
    round: 0
  });
});

test("the limit decides how many rounds of fixes come before the user", () => {
  const red = [...BUILT, step("gate", "failed")];

  expect(planned(red, RunFlow.TASK, 0)).toEqual({ kind: "decision", round: 0 });
  expect(planned([...red, step("fixes", "passed", 1), step("gate", "failed", 1)], RunFlow.TASK, 1)).toEqual({
    kind: "decision",
    round: 1
  });
});

test("an update of dependencies has no tests step and ends when nothing was outdated", () => {
  const steps = [step("prepare"), step("baseline")];

  expect(planned([...steps, step("build")], RunFlow.DEPENDENCIES)).toEqual({ kind: "gate", round: 0 });
  expect(planned([...steps, { ...step("build"), changedFiles: [] }], RunFlow.DEPENDENCIES)).toBeNull();
});

test("a routine that reports ends with its report", () => {
  expect(planned([], RunFlow.TRIAGE)).toEqual({ kind: "report", round: 0 });
  expect(planned([], RunFlow.COVERAGE)).toEqual({ kind: "prepare", round: 0 });
  expect(planned([step("prepare")], RunFlow.COVERAGE)).toEqual({ kind: "report", round: 0 });
  expect(planned([step("report")], RunFlow.TRIAGE)).toBeNull();
});
