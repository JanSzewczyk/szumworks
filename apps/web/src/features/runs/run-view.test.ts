import type { RunDetails, RunStep } from "@szumworks/shared/run";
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

function judged(...criteria: Array<[criterion: number, met: boolean]>): RunStep["result"] {
  return {
    changedFiles: [],
    criteria: criteria.map(([criterion, met]) => ({ criterion, evidence: "test", met })),
    findings: [],
    notes: "",
    question: null,
    status: "done"
  };
}

function statuses(steps: Array<RunStep>): Record<string, string> {
  return Object.fromEntries(stepViews(steps, "task").map(({ kind, status }) => [kind, status]));
}

test("a run that has not started has all nine steps ahead", () => {
  const views = stepViews([], "task");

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
  expect(stepViews(steps, "task").find(({ kind }) => kind === "gate")?.attempts).toHaveLength(2);
});

test("one member who finds a criterion not met outweighs the others", () => {
  const steps = [
    step("build", { result: judged([1, true], [2, true]), role: "developer" }),
    step("review", { result: judged([1, false]), role: "reviewer" })
  ];
  const run = { task: { criteria: ["pierwsze", "drugie", "trzecie"] } } as RunDetails["run"];

  const views = criterionViews({ run, steps });

  expect(views.map(({ met }) => met)).toEqual([false, true, null]);
  expect(views[0]?.evidence.map(({ role }) => role)).toEqual(["reviewer", "developer"]);
});

test("only what a member said last counts", () => {
  const steps = [
    step("review", { result: judged([1, false]), role: "reviewer" }),
    step("review", { result: judged([1, true]), role: "reviewer", round: 1 })
  ];
  const run = { task: { criteria: ["pierwsze"] } } as RunDetails["run"];

  expect(criterionViews({ run, steps })[0]?.met).toBe(true);
});

test("notes of an earlier review are set apart also when the last one has none", () => {
  const steps = [step("review", { result: judged() }), step("review", { result: judged(), round: 1 })];
  const notes = [{ id: 1, stepId: "review-0" }] as RunDetails["notes"];

  expect(splitNotes({ notes, steps })).toEqual({ current: [], earlier: notes });
});

test("a run that only reports shows the steps of its own flow", () => {
  expect(stepViews([step("report")], "repository").map(({ kind, status }) => [kind, status])).toEqual([
    ["report", "passed"]
  ]);
  expect(stepViews([], "dependencies").map(({ kind }) => kind)).not.toContain("tests");
});
