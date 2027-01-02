import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { expect, test } from "vitest";

import { attention, working } from "./attention";

function project(id: string, patch: Partial<Project> = {}): Project {
  return { enabled: true, folderState: "ok", id, name: id, status: "ready", ...patch } as Project;
}

function task(id: string, patch: Partial<Task>): Task {
  return { checkKind: null, id, priority: "medium", state: "idea", title: id, ...patch } as Task;
}

test("shows only projects that wait on you, urgent ones first", () => {
  const result = attention({
    checks: [],
    projects: [project("quiet"), project("review"), project("broken", { status: "needs-fix" })],
    runs: [],
    tasks: [
      task("pomysł", { projectId: "quiet" }),
      task("zamknięte", { checkKind: "ci", projectId: "quiet", state: "done" }),
      task("PR", { projectId: "review", state: "review" })
    ]
  });

  expect(result.map((item) => item.project.id)).toEqual(["broken", "review"]);
  expect(result[1]?.reasons.map((reason) => reason.text)).toEqual(["Do przeglądu: PR"]);
});

test("does not report a failing gate twice", () => {
  const [only] = attention({
    checks: [],
    projects: [project("p", { status: "needs-fix" })],
    runs: [],
    tasks: [task("Bramka nie przechodzi na main", { checkKind: "gate", projectId: "p" })]
  });

  expect(only?.reasons.map(({ kind }) => kind)).toEqual(["check-task"]);
});

test("names what is wrong with the project itself and with its tasks", () => {
  const [only] = attention({
    checks: [],
    projects: [project("p", { folderState: "missing", status: "needs-fix" })],
    runs: [],
    tasks: [task("PR", { projectId: "p", state: "review" }), task("stoi", { projectId: "p", state: "blocked" })]
  });

  expect(only?.reasons.map(({ kind }) => kind)).toEqual(["no-folder", "gate-fails", "task-review", "task-blocked"]);
});

test("says which enabled check could not run", () => {
  const checks = [
    { enabled: true, kind: "ci", message: "brak sieci", outcome: "unknown", projectId: "p" },
    { enabled: false, kind: "security", message: "x", outcome: "unknown", projectId: "p" }
  ] as Array<Check>;

  const [only] = attention({ checks, projects: [project("p")], runs: [], tasks: [] });

  expect(only?.reasons.map((reason) => reason.text)).toEqual([
    "Nie udało się sprawdzić (Czerwone CI na głównej gałęzi): brak sieci"
  ]);
  expect(only?.reasons[0]).toMatchObject({ checkKind: "ci", kind: "unchecked", subject: "brak sieci" });
});

function run(id: string, patch: Partial<RunSummary>): RunSummary {
  return { ci: null, id, projectId: "p", status: "running", task: { title: id }, taskId: id, ...patch } as RunSummary;
}

function step(kind: NonNullable<RunSummary["currentStep"]>["kind"]): RunSummary["currentStep"] {
  return { kind, memberId: null, memberName: null, startedAt: "2026-03-02T10:00:00.000Z" };
}

test("shows the runs that wait on you, a question first, and not their tasks again", () => {
  const runs = [
    run("trwa", {}),
    run("decyzja", { status: "waiting-decision" }),
    run("czeka na CI", { ci: "pending", status: "published" }),
    run("zielone", { ci: "passed", status: "published" }),
    run("pytanie", { status: "waiting-answer" }),
    run("scalone", { status: "merged" })
  ];

  const [only] = attention({
    checks: [],
    projects: [project("p")],
    runs,
    tasks: [task("zielone", { projectId: "p", state: "review" })]
  });

  expect(only?.reasons.map((reason) => reason.text)).toEqual([
    "Pytanie zespołu: pytanie",
    "Zmiana do decyzji: decyzja",
    "PR gotowy do scalenia: zielone"
  ]);
  expect(only?.reasons.map(({ kind }) => kind)).toEqual(["question", "decision", "merge"]);
  expect(working(runs).map(({ id }) => id)).toEqual(["trwa", "czeka na CI"]);
});

test("names a run that will not go on by itself", () => {
  const [only] = attention({
    checks: [],
    projects: [project("p")],
    runs: [
      run("stoi", { status: "blocked" }),
      run("zatrzymany", { status: "stopped" }),
      run("czerwone", { ci: "failed", status: "published" })
    ],
    tasks: []
  });

  expect(only?.reasons.map(({ kind }) => kind)).toEqual(["blocked", "stopped", "ci-failed"]);
});

test("a project that is off still shows what waits in its run", () => {
  const result = attention({
    checks: [],
    projects: [project("p", { enabled: false, status: "needs-fix" })],
    runs: [run("decyzja", { status: "waiting-decision" })],
    tasks: []
  });

  expect(result[0]?.reasons.map((reason) => reason.runId)).toEqual(["decyzja"]);
});

test("a specification and a plan are named as what they are", () => {
  const [only] = attention({
    checks: [],
    projects: [project("p")],
    runs: [
      run("filtry", { currentStep: step("spec-approval"), status: "waiting-decision" }),
      run("eksport", { currentStep: step("plan-approval"), status: "waiting-decision" })
    ],
    tasks: []
  });

  expect(only?.reasons.map(({ text }) => text)).toEqual([
    "Specyfikacja do zatwierdzenia: filtry",
    "Plan do zatwierdzenia: eksport"
  ]);
  expect(only?.reasons.map(({ kind }) => kind)).toEqual(["spec", "plan"]);
});

test("says which check opened a task, while the task itself asks for nothing", () => {
  const [only] = attention({
    checks: [],
    projects: [project("p")],
    runs: [],
    tasks: [
      task("nazwy", { checkKind: "names", projectId: "p", state: "idea" }),
      task("alerty", { checkKind: "security", projectId: "p", state: "review" })
    ]
  });

  expect(only?.reasons.map(({ kind, checkKind }) => [kind, checkKind])).toEqual([
    ["check-task", "names"],
    ["task-review", null]
  ]);
});
