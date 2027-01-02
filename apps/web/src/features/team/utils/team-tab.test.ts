import { expect, test } from "vitest";

import { parseTeamSearch } from "./team-tab";

test.each([
  [{}, {}],
  [{ tab: "work" }, { tab: "work" }],
  [{ tab: "agents" }, { tab: "agents" }],
  [{ tab: "other" }, { tab: "agents" }],
  [
    { dialog: "add", tab: "work" },
    { dialog: "add", tab: "work" }
  ],
  [{ dialog: "other" }, {}]
])("the address of %o", (search, parsed) => {
  expect(parseTeamSearch(search)).toEqual(parsed);
});
