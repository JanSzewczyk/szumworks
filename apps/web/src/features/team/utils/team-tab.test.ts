import { expect, test } from "vitest";

import { parseTeamSearch } from "./team-tab";

test.each([
  [{}, {}],
  [{ tab: "work" }, { tab: "work" }],
  [{ tab: "agents" }, { tab: "agents" }],
  [{ tab: "other" }, { tab: "agents" }]
])("the tab of %o", (search, parsed) => {
  expect(parseTeamSearch(search)).toEqual(parsed);
});
