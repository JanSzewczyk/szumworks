import { FLOWS } from "@szumworks/shared/constants/flow";
import { RunFlow } from "@szumworks/shared/types/flow";
import { FailureCode, RunStepStatus } from "@szumworks/shared/types/run";
import { expect, test } from "vitest";
import { nextSteps, type PastStep } from "#engine/flow";

const FAILURE = { code: FailureCode.TURN_LIMIT, detail: "" };

function step(kind: PastStep["kind"], status: PastStep["status"] = "passed", round = 0): PastStep {
  return { changedFiles: ["src/a.ts"], failure: null, kind, modulePath: null, part: null, round, status };
}

function planned(steps: Array<PastStep>, flow: RunFlow = RunFlow.TASK, maxFixRounds = 2) {
  const next = nextSteps(steps, {
    affectedBy: () => [],
    flow: FLOWS[flow],
    maxFixRounds,
    modules: [],
    partsOf: () => []
  });
  if (!next) return null;
  expect(next).toHaveLength(1);
  const [{ kind, round } = { kind: null, round: 0 }] = next;
  return { kind, round };
}

const BUILT = [step("prepare"), step("baseline"), step("build"), step("tests")];

test("goes through the steps in order when everything passes", () => {
  const done: Array<PastStep> = [];
  for (let count = 0; count < 8; count += 1) {
    const next = planned(done);
    if (next?.kind) done.push(step(next.kind));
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

const MODULE_STEPS = ["build", "tests", "module-gate"] as const;

function inModule(modulePath: string, values: Partial<PastStep>): PastStep {
  return { ...step("build"), modulePath, ...values };
}

function plannedOf(steps: Array<PastStep>, affected: Array<string> = [], flow: RunFlow = RunFlow.MODULES) {
  return nextSteps(steps, {
    affectedBy: () => affected,
    flow: FLOWS[flow],
    maxFixRounds: 2,
    modules: flow === RunFlow.MODULES ? ["api", "web"] : [],
    partsOf: () => ["a", "b"]
  })?.map(({ kind, modulePath, part, round }) =>
    [kind, modulePath, part, round].filter((item) => item !== null).join(" ")
  );
}

const MODULES_BUILT = [
  step("prepare"),
  step("baseline"),
  ...["api", "web"].flatMap((path) => MODULE_STEPS.map((kind) => inModule(path, { kind })))
];

test("each module is finished before the next one starts", () => {
  expect(plannedOf(MODULES_BUILT.slice(0, 2))).toEqual(["build api 0"]);
  expect(plannedOf(MODULES_BUILT.slice(0, 5))).toEqual(["build web 0"]);
  expect(plannedOf(MODULES_BUILT)).toEqual(["gate 0"]);
});

test("a red gate repairs the modules it names, one after another, and the others are left alone", () => {
  const red = [...MODULES_BUILT, step("gate", "failed")];
  const repaired = [
    ...red,
    inModule("web", { kind: "fixes", round: 1 }),
    inModule("web", { kind: "module-gate", round: 1 })
  ];
  expect(plannedOf(red, ["web"])).toEqual(["fixes web 1"]);
  expect(plannedOf(repaired, ["web"])).toEqual(["gate 1"]);
  expect(plannedOf(red)).toEqual(["fixes api 1"]);
  const first = [
    ...red,
    inModule("api", { kind: "fixes", round: 1 }),
    inModule("api", { kind: "module-gate", round: 1 })
  ];
  expect(plannedOf(first)).toEqual(["fixes web 1"]);
});

test("verdicts of everyone are heard before anything goes back", () => {
  const green = [...MODULES_BUILT, step("gate")];
  const verified = [...green, step("verify", "failed")];
  const reviewed = [...verified, { ...step("review"), part: "a" }];
  expect(plannedOf(green)).toEqual(["verify 0"]);
  expect(plannedOf(verified)).toEqual(["review a 0"]);
  expect(plannedOf(reviewed)).toEqual(["review b 0"]);
  expect(plannedOf([...reviewed, { ...step("review"), part: "b" }])).toEqual(["qa 0"]);
  expect(plannedOf([...reviewed, { ...step("review"), part: "b" }, step("qa")], ["api"])).toEqual(["fixes api 1"]);
});

test("research runs at the same time and only what is missing is done again", () => {
  const approved = [step("prepare"), step("specification"), step("spec-approval")];
  const interrupted = { ...step("research", "interrupted"), part: "b" };
  expect(plannedOf(approved, [], RunFlow.FEATURE)).toEqual(["research a 0", "research b 0"]);
  expect(plannedOf([...approved, { ...step("research"), part: "a" }, interrupted], [], RunFlow.FEATURE)).toEqual([
    "research b 0"
  ]);
});

test("a feature ends with its slices, and each of its documents returns to the one who wrote it", () => {
  const specified = [step("prepare"), step("specification"), step("spec-approval")];
  const researched = [
    ...specified,
    { ...step("research"), part: "a" },
    { ...step("research"), part: "b" },
    step("questions")
  ];
  const plan = [...researched, step("plan"), step("plan-review")];
  function at(steps: Array<PastStep>) {
    return plannedOf(steps, [], RunFlow.FEATURE);
  }

  expect(at([step("prepare"), step("specification"), step("spec-approval", "failed")])).toEqual(["specification 1"]);
  expect(at([...plan, step("plan-approval", "failed")])).toEqual(["plan 1"]);
  expect(at([...plan, step("plan-approval"), step("split", "failed")])).toEqual(["plan 1"]);
  expect(at([...plan, step("plan-approval"), step("split")])).toBeUndefined();
});
