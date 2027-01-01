import { expect, test } from "vitest";

import { bodyOf, type CardSnapshot, type CardValues, merge, parseBody } from "#board/card";

const VALUES: CardValues = {
  criteria: "a\nb",
  description: "cel",
  line: "utrzymanie",
  modules: "",
  priority: "Średni",
  project: "app",
  state: "Pomysły",
  title: "Tytuł"
};

test("reads back the goal, criteria and task from the text it wrote", () => {
  const body = bodyOf("Cel\n\nDrugi akapit", "a\nb", "task-1");

  expect(parseBody(body.replaceAll("\n", "\r\n"))).toEqual({
    criteria: "a\nb",
    description: "Cel\n\nDrugi akapit",
    taskId: "task-1"
  });
});

test("says nothing about criteria when the section is gone", () => {
  expect(parseBody("tylko cel").criteria).toBeNull();
});

test.each([
  ["only the app changed", "Pomysły", "W toku", "Pomysły", { conflict: false, pull: undefined, push: true }],
  ["only GitHub changed", "Pomysły", "Pomysły", "Gotowe", { conflict: false, pull: "Gotowe", push: false }],
  ["both changed", "Pomysły", "W toku", "Gotowe", { conflict: true, pull: "Gotowe", push: false }],
  ["both changed alike", "Pomysły", "Gotowe", "Gotowe", { conflict: false, pull: undefined, push: false }],
  ["the column is empty", "Pomysły", "Pomysły", null, { conflict: false, pull: undefined, push: true }]
])("when %s", (_, base, local, remote, expected) => {
  const snapshot: CardSnapshot = { ...VALUES, state: base };

  const result = merge(snapshot, { ...VALUES, state: local }, { ...VALUES, state: remote });

  expect({
    conflict: result.conflicts.includes("state"),
    pull: result.pull.state,
    push: result.push.includes("state")
  }).toEqual(expected);
});
