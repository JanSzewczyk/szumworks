import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import { resolveMember, settingsProblems, templateFrom } from "@szumworks/shared/utils/member";
import { expect, test } from "vitest";

test("a template keeps only what was chosen, plus name and role", () => {
  const resolved = resolveMember(DEFAULT_LIMITS, { description: "d" }, { maxTurns: 10, name: "N" });

  expect(templateFrom(resolved)).toEqual({ description: "d", maxTurns: 10, name: "N", role: "developer" });
});

test("a limit that is not a positive number is a problem", () => {
  const { settings } = resolveMember(DEFAULT_LIMITS, null, { description: "d", maxCostUsd: Number.NaN, name: "N" });

  expect(settingsProblems(settings)).toEqual(["Limity muszą być dodatnimi liczbami, a tury i minuty całkowitymi"]);
});
