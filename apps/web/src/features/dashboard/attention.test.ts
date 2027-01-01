import type { Check } from "@szumworks/shared/check";
import type { Project } from "@szumworks/shared/project";
import type { Task } from "@szumworks/shared/task";
import { expect, test } from "vitest";

import { attention } from "./attention";

function project(id: string, patch: Partial<Project> = {}): Project {
  return { enabled: true, folderState: "ok", id, name: id, status: "ready", ...patch } as Project;
}

function task(id: string, patch: Partial<Task>): Task {
  return { checkKind: null, id, priority: "medium", state: "idea", title: id, ...patch } as Task;
}

test("shows only projects that wait on you, urgent ones first", () => {
  const result = attention(
    [project("quiet"), project("review"), project("broken", { status: "needs-fix" })],
    [
      task("pomysł", { projectId: "quiet" }),
      task("zamknięte", { checkKind: "ci", projectId: "quiet", state: "done" }),
      task("PR", { projectId: "review", state: "review" })
    ],
    []
  );

  expect(result.map((item) => item.project.id)).toEqual(["broken", "review"]);
  expect(result[1]?.reasons.map((reason) => reason.text)).toEqual(["Do przeglądu: PR"]);
});

test("does not report a failing gate twice", () => {
  const [only] = attention(
    [project("p", { status: "needs-fix" })],
    [task("Bramka nie przechodzi na main", { checkKind: "gate", projectId: "p" })],
    []
  );

  expect(only?.reasons).toHaveLength(1);
});

test("says which enabled check could not run", () => {
  const checks = [
    { enabled: true, kind: "ci", message: "brak sieci", outcome: "unknown", projectId: "p" },
    { enabled: false, kind: "security", message: "x", outcome: "unknown", projectId: "p" }
  ] as Array<Check>;

  const [only] = attention([project("p")], [], checks);

  expect(only?.reasons.map((reason) => reason.text)).toEqual([
    "Nie udało się sprawdzić (Czerwone CI na głównej gałęzi): brak sieci"
  ]);
});
