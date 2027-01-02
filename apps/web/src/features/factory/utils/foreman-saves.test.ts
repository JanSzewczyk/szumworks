import { ROUTINE_KINDS } from "@szumworks/shared/constants/routine";
import { expect, test } from "vitest";

import { type ForemanProjectValues, toForemanProjectValues } from "../schemas/foreman-project-values";
import { project, routine } from "../test/story-data";
import { foremanSaves, withSave } from "./foreman-saves";

const SAVED = toForemanProjectValues(
  project(),
  ROUTINE_KINDS.map((kind) => routine({ enabled: false, kind }))
);

function typed(
  lines: Partial<ForemanProjectValues["lines"]>,
  routines: Partial<ForemanProjectValues["routines"]> = {}
): ForemanProjectValues {
  return { lines: { ...SAVED.lines, ...lines }, routines: { ...SAVED.routines, ...routines } };
}

const ON = { enabled: true, intervalDays: 7, memberId: null };

test("nothing changed means nothing to send", () => {
  expect(foremanSaves(SAVED, typed({}))).toEqual([]);
});

test("sends only what changed", () => {
  const monthly = { ...SAVED.routines.coverage, intervalDays: 30 };
  expect(foremanSaves(SAVED, typed({}, { coverage: monthly }))).toEqual([{ key: "coverage", settings: monthly }]);
  expect(foremanSaves(SAVED, typed({ features: !SAVED.lines.features }))).toEqual([
    { key: "lines", lines: { features: !SAVED.lines.features } }
  ]);
});

test("the work of a line that is being switched on goes before the line, the rest after it", () => {
  const before = typed({ discovery: false, maintenance: true });
  const after = typed({ discovery: true, maintenance: false }, { coverage: ON, discovery: ON });
  expect(foremanSaves(before, after).map(({ key }) => key)).toEqual(["discovery", "lines", "coverage"]);
});

test("what was saved is not sent again", () => {
  const after = typed({ discovery: true }, { coverage: ON, triage: ON });
  const [first, ...others] = foremanSaves(SAVED, after);
  if (!first) throw new Error("Nothing to save");
  expect(foremanSaves(withSave(SAVED, first), after)).toEqual(others);
  expect(foremanSaves(foremanSaves(SAVED, after).reduce(withSave, SAVED), after)).toEqual([]);
});
