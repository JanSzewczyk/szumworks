import { expect, test } from "vitest";

import { DEFAULT_LIMITS, resolveMember, settingsProblems, templateFrom } from "./team.ts";

test("a template keeps only what was chosen, plus name and role", () => {
  const resolved = resolveMember(DEFAULT_LIMITS, { description: "d" }, { name: "N", maxTurns: 10 });

  expect(templateFrom(resolved)).toEqual({ name: "N", role: "developer", description: "d", maxTurns: 10 });
});

test("a limit that is not a positive number is a problem", () => {
  const { settings } = resolveMember(DEFAULT_LIMITS, null, { name: "N", description: "d", maxCostUsd: Number.NaN });

  expect(settingsProblems(settings)).toEqual(["Limity muszą być dodatnimi liczbami, a tury i minuty całkowitymi"]);
});
