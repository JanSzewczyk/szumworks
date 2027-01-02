import { expect, test } from "vitest";

import { tabOfPath } from "./project-tab";

test.each([
  ["/projects/$projectId/", "overview"],
  ["/projects/$projectId/gate", "gate"],
  ["/projects/$projectId/schedule", "schedule"],
  ["/projects/$projectId/config", "config"],
  [undefined, "overview"]
])("the tab of %s is %s", (path, tab) => {
  expect(tabOfPath(path)).toBe(tab);
});
