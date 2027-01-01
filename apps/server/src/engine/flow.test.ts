import { FailureCode, RunStepStatus } from "@szumworks/shared/run";
import { expect, test } from "vitest";
import { type FlowStep, nextStep } from "#engine/flow";

const FAILURE = { code: FailureCode.TURN_LIMIT, detail: "" };

function step(kind: FlowStep["kind"], status: FlowStep["status"] = "passed", round = 0): FlowStep {
  return { changedFiles: ["src/a.ts"], failure: null, kind, round, status };
}

const BUILT = [step("prepare"), step("baseline"), step("build"), step("tests")];

test("goes through the steps in order when everything passes", () => {
  const done: Array<FlowStep> = [];
  for (let count = 0; count < 8; count += 1) done.push(step(nextStep(done).kind));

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

  expect(nextStep(first)).toEqual({ kind: "fixes", round: 1 });
  expect(nextStep(second)).toEqual({ kind: "fixes", round: 2 });
  expect(nextStep(third)).toEqual({ kind: "decision", round: 2 });
});

test("rounds after a red gate and after a review count together", () => {
  const steps = [...BUILT, step("gate", "failed"), step("fixes", "passed", 1), step("gate", "passed", 1)];
  const reviewed = [...steps, step("review", "failed", 1), step("fixes", "passed", 2), step("gate", "passed", 2)];

  expect(nextStep([...steps, step("review", "failed", 1)])).toEqual({ kind: "fixes", round: 2 });
  expect(nextStep([...reviewed, step("review", "failed", 2)])).toEqual({ kind: "decision", round: 2 });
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

  expect(nextStep(steps)).toEqual({ kind: "fixes", round: 3 });
  expect(nextStep([...steps, step("fixes", "passed", 3), step("gate", "failed", 3)])).toEqual({
    kind: "fixes",
    round: 4
  });
});

test("fixes that changed nothing go straight to the user", () => {
  const fixes = { ...step("fixes", "passed", 1), changedFiles: [] };

  expect(nextStep([...BUILT, step("gate", "failed"), fixes])).toEqual({ kind: "decision", round: 1 });
});

test.each(["prepare", "build", "tests", "gate", "review", "fixes", "publish"] as const)(
  "an interrupted %s is planned once more",
  (kind) => {
    expect(nextStep([step(kind, RunStepStatus.INTERRUPTED, 1)])).toEqual({ kind, round: 1 });
  }
);

test("a step that failed on a limit is repeated, and a red baseline starts from a new branch", () => {
  expect(nextStep([{ ...step("review", "failed"), failure: FAILURE }])).toEqual({ kind: "review", round: 0 });
  expect(nextStep([step("prepare"), { ...step("baseline", "failed"), failure: FAILURE }])).toEqual({
    kind: "prepare",
    round: 0
  });
});
