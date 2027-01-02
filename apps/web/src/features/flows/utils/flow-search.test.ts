import { expect, test } from "vitest";

import { parseFlowSearch } from "./flow-search";

test.each([
  [
    { step: "review", view: "list" },
    { step: "review", view: "list" }
  ],
  [{ step: "review" }, { step: "review" }],
  [{ step: "nope", view: "graph" }, { view: "graph" }],
  [{ step: "review", view: "table" }, { step: "review" }],
  [{ other: 1 }, {}]
])("the search %o", (search, expected) => {
  expect(parseFlowSearch(search)).toEqual(expected);
});
