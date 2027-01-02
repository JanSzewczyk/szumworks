import { expect, test } from "vitest";

import { entry } from "../test/story-data";
import { groupEntries, shortName } from "./catalog-groups";

const ENTRIES = [
  entry("web:developer", { description: "Not for tests, use tester" }),
  entry("web:tester"),
  entry("api:developer", { description: "Not for tests, use tester" }),
  entry("notes", { description: "Own one", origin: "~/.claude" }),
  entry("web:tester", { description: "From another source" })
];

function names(search: string): Array<[string, Array<string>]> {
  return groupEntries(ENTRIES, search).map(({ entries, heading }) => [heading, entries.map(({ name }) => name)]);
}

test("the name goes without its plugin", () => {
  expect(shortName("web:tester")).toBe("tester");
  expect(shortName("notes")).toBe("notes");
});

test("entries are grouped by plugin, each name once", () => {
  expect(names("")).toEqual([
    ["~/.claude", ["notes"]],
    ["api", ["api:developer"]],
    ["web", ["web:developer", "web:tester"]]
  ]);
});

test("a match in the name goes before one in the description", () => {
  expect(names(" Tester ")).toEqual([
    ["web", ["web:tester", "web:developer"]],
    ["api", ["api:developer"]]
  ]);
});

test("nothing matches", () => {
  expect(names("zzz")).toEqual([]);
});
