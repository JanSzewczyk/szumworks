import { CHECK_KINDS } from "@szumworks/shared/constants/check";
import { expect, test } from "vitest";

import { type GuardProjectValues, toGuardProjectValues } from "../schemas/guard-project-values";
import { check } from "../test/story-data";
import { guardSaves, withSave } from "./guard-saves";

const SAVED = toGuardProjectValues(CHECK_KINDS.map((kind) => check(kind, { enabled: false })));

function typed(checks: Partial<GuardProjectValues["checks"]>): GuardProjectValues {
  return { checks: { ...SAVED.checks, ...checks } };
}

const GATE = { enabled: true, intervalMinutes: 10_080 };
const CI = { enabled: false, intervalMinutes: 360 };

test("nothing changed means nothing to send", () => {
  expect(guardSaves(SAVED, typed({}))).toEqual([]);
});

test("sends only the checks that changed, in the order on screen", () => {
  expect(guardSaves(SAVED, typed({ ci: CI, gate: GATE }))).toEqual([
    { key: "ci", settings: CI },
    { key: "gate", settings: GATE }
  ]);
});

test("what was saved is not sent again", () => {
  const after = typed({ ci: CI, gate: GATE });
  expect(guardSaves(withSave(SAVED, { key: "ci", settings: CI }), after)).toEqual([{ key: "gate", settings: GATE }]);
});
