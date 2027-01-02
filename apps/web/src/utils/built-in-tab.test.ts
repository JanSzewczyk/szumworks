import { expect, test } from "vitest";

import { parseBuiltInSearch, parseBuiltInTab } from "./built-in-tab";

test.each([
  ["config", "config"],
  ["overview", "overview"],
  ["work", "overview"],
  [undefined, "overview"]
])("the address %j opens the tab %s", (value, tab) => {
  expect(parseBuiltInTab(value)).toBe(tab);
});

test.each([
  [{}, {}],
  [{ tab: "config" }, { tab: "config" }],
  [
    { project: "p1", tab: "config" },
    { project: "p1", tab: "config" }
  ],
  [{ project: "p1", tab: "overview" }, { tab: "overview" }],
  [{ project: 1, tab: "config" }, { tab: "config" }]
])("the address %j means %j", (search, expected) => {
  expect(parseBuiltInSearch(search)).toEqual(expected);
});
