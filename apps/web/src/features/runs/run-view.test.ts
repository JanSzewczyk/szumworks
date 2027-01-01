import type { RunDetails, RunStep } from "@szumworks/shared/schemas/run";
import { expect, test } from "vitest";

import { criterionViews, splitNotes, stepViews } from "./run-view";

function step(kind: RunStep["kind"], patch: Partial<RunStep> = {}): RunStep {
  return {
    id: `${kind}-${patch.round ?? 0}`,
    kind,
    result: null,
    role: null,
    round: 0,
    status: "passed",
    ...patch
  } as RunStep;
}

const TASK: Parameters<typeof stepViews>[1] = { flow: "task", flowPlan: null, modulePaths: [] };

function judged(...criteria: Array<[criterion: number, met: boolean]>): RunStep["result"] {
  return {
    changedFiles: [],
    criteria: criteria.map(([criterion, met]) => ({ criterion, evidence: "test", met, proofs: [] })),
    findings: [],
    notes: "",
    question: null,
    status: "done"
  };
}

function proof(criterion: number, isValid = true): RunDetails["evidence"][number] {
  return { criterion, id: criterion, isValid, kind: "test", name: "test", ref: "a.test.ts", stepId: "", text: "" };
}

function statuses(steps: Array<RunStep>): Record<string, string> {
  return Object.fromEntries(stepViews(steps, TASK).map(({ kind, status }) => [kind, status]));
}

test("a run that has not started has all nine steps ahead", () => {
  const views = stepViews([], TASK);

  expect(views).toHaveLength(9);
  expect(new Set(views.map(({ status }) => status))).toEqual(new Set(["pending"]));
});

test("a step that was not needed is skipped only once the run is past it", () => {
  const until = [step("prepare"), step("baseline"), step("build"), step("gate")];

  expect(statuses([...until, step("review", { status: "running" })])).toMatchObject({
    fixes: "pending",
    review: "running",
    tests: "skipped"
  });
  expect(statuses([...until, step("review"), step("decision", { status: "waiting" })])).toMatchObject({
    decision: "waiting",
    fixes: "skipped",
    publish: "pending"
  });
});

test("after a round of fixes the gate runs again and the review is ahead again", () => {
  const steps = [
    step("gate"),
    step("review", { status: "failed" }),
    step("fixes", { round: 1 }),
    step("gate", { round: 1, status: "running" })
  ];

  expect(statuses(steps)).toMatchObject({ fixes: "passed", gate: "running", review: "pending" });
  expect(stepViews(steps, TASK).find(({ kind }) => kind === "gate")?.attempts).toHaveLength(2);
});

test("one member who finds a criterion not met outweighs the others", () => {
  const steps = [
    step("build", { result: judged([1, true], [2, true]), role: "developer" }),
    step("review", { result: judged([1, false]), role: "reviewer" })
  ];
  const run = { task: { criteria: ["pierwsze", "drugie", "trzecie"] } } as RunDetails["run"];

  const views = criterionViews({ evidence: [proof(1), proof(2)], run, steps });

  expect(views.map(({ state }) => state)).toEqual(["notMet", "met", "unproven"]);
  expect(views[0]?.judgements.map(({ role }) => role)).toEqual(["reviewer"]);
});

test("only what a member said last counts", () => {
  const steps = [
    step("review", { result: judged([1, false]), role: "reviewer" }),
    step("review", { result: judged([1, true]), role: "reviewer", round: 1 })
  ];
  const run = { task: { criteria: ["pierwsze"] } } as RunDetails["run"];

  expect(criterionViews({ evidence: [proof(1)], run, steps })[0]?.state).toBe("met");
});

test("notes of an earlier review are set apart also when the last one has none", () => {
  const steps = [step("review", { result: judged() }), step("review", { result: judged(), round: 1 })];
  const notes = [{ id: 1, stepId: "review-0" }] as RunDetails["notes"];

  expect(splitNotes({ notes, steps })).toEqual({ current: [], earlier: notes });
});

test("a run that only reports shows the steps of its own flow", () => {
  expect(
    stepViews([step("report")], { flow: "repository", flowPlan: null, modulePaths: [] }).map(({ kind, status }) => [
      kind,
      status
    ])
  ).toEqual([["report", "passed"]]);
  expect(
    stepViews([], { flow: "dependencies", flowPlan: null, modulePaths: [] }).map(({ kind }) => kind)
  ).not.toContain("tests");
});

test("a claim without a valid proof leaves the criterion unproven", () => {
  const steps = [step("verify", { result: judged([1, true]), role: "reviewer" })];
  const run = { task: { criteria: ["pierwsze"] } } as RunDetails["run"];

  expect(criterionViews({ evidence: [], run, steps })[0]?.state).toBe("unproven");
  expect(criterionViews({ evidence: [proof(1, false)], run, steps })[0]?.state).toBe("unproven");
});

test("who checked the whole change outweighs a developer who saw one module", () => {
  const steps = [
    step("build", { modulePath: "api", result: judged([1, false]), role: "developer" }),
    step("verify", { result: judged([1, true]), role: "reviewer" })
  ];
  const run = { task: { criteria: ["pierwsze"] } } as RunDetails["run"];

  expect(criterionViews({ evidence: [proof(1)], run, steps })[0]?.state).toBe("met");
});

test("modules are shown one after another, and fixes in one leave the other as it was", () => {
  const done = ["api", "web"].flatMap((modulePath) =>
    (["build", "module-gate"] as const).map((kind) => step(kind, { id: `${kind}-${modulePath}`, modulePath }))
  );
  const fixing = [
    step("prepare"),
    step("baseline"),
    ...done,
    step("gate", { status: "failed" }),
    step("fixes", { modulePath: "api", round: 1, status: "running" })
  ];
  const views = stepViews(fixing, { flow: "modules", flowPlan: null, modulePaths: ["api", "web"] });

  expect(views.slice(2, 10).map(({ key }) => key)).toEqual([
    "build:api",
    "tests:api",
    "fixes:api",
    "module-gate:api",
    "build:web",
    "tests:web",
    "fixes:web",
    "module-gate:web"
  ]);
  expect(views.find(({ key }) => key === "fixes:api")?.status).toBe("running");
  expect(views.find(({ key }) => key === "module-gate:web")?.status).toBe("passed");
  expect(views.find(({ key }) => key === "gate")?.status).toBe("pending");
});

test("research runs until the last member is done", () => {
  const steps = [
    step("research", { part: "a", status: "running" }),
    step("research", { id: "b", part: "b", status: "passed" })
  ];
  const views = stepViews(steps, { flow: "feature", flowPlan: null, modulePaths: [] });
  expect(views.find(({ kind }) => kind === "research")?.status).toBe("running");
});

test("a proof several members named counts once, and refused ones show only when nothing else proves it", () => {
  const run = { task: { criteria: ["pierwsze"] } } as RunDetails["run"];
  const again = { ...proof(1), id: 2 };
  const refused = { ...proof(1, false), id: 3, kind: "command" as const, ref: "npm test | tail" };

  expect(criterionViews({ evidence: [proof(1), again, refused], run, steps: [] })[0]?.proofs).toEqual([again]);
  expect(criterionViews({ evidence: [refused], run, steps: [] })[0]?.proofs).toEqual([refused]);
});
