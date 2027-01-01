import type { ModuleInput } from "@szumworks/shared/schemas/project";
import type { Member } from "@szumworks/shared/schemas/team";
import { expect, test } from "vitest";

import { coverageProblems } from "./coverage";

const MODULE = { name: "api", path: "apps/api" } as ModuleInput;

function member(role: "developer" | "reviewer", changes: Partial<Member> = {}): Member {
  return {
    baseMissing: false,
    enabled: true,
    isDefault: false,
    scope: { kind: "project" },
    settings: { role },
    ...changes
  } as Member;
}

test("a module with a developer and a reviewer takes tasks", () => {
  expect(coverageProblems([MODULE], [member("developer"), member("reviewer")])).toEqual([]);
});

test("a switched off or broken member does not count", () => {
  const members = [member("developer", { enabled: false }), member("reviewer", { baseMissing: true })];

  expect(coverageProblems([MODULE], members)).toEqual(["api: nie przyjmie zadań, brakuje programisty i recenzenta."]);
});

test("a member of another module does not count", () => {
  const elsewhere = member("developer", { scope: { kind: "modules", paths: ["apps/web"] } });

  expect(coverageProblems([MODULE], [elsewhere, member("reviewer")])).toEqual([
    "api: nie przyjmie zadań, brakuje programisty."
  ]);
});

test("several developers need a default one", () => {
  const members = [member("developer"), member("developer"), member("reviewer")];

  expect(coverageProblems([MODULE], members)).toEqual(["api: kilku programistów, a żaden nie jest domyślny."]);
});
