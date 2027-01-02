import { expect, test } from "vitest";

import { parseForemanTab } from "./foreman-tab";

test.each([
  ["config", "config"],
  ["overview", "overview"],
  ["work", "overview"],
  [undefined, "overview"]
])("the address %j opens the tab %s", (value, tab) => {
  expect(parseForemanTab(value)).toBe(tab);
});
