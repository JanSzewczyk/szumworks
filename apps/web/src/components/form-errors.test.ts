import { expect, test } from "vitest";

import { fieldErrors } from "./form-errors.ts";

test("nests errors by field name and joins the messages of one field", () => {
  const errors = fieldErrors([
    { field: "modules.1.path", message: "a" },
    { field: "modules.1.path", message: "b" },
    { field: "modules.1.path", message: "a" },
    { field: "name", message: "c" }
  ]);

  expect(errors).toEqual({
    modules: { "1": { path: { message: "a\nb", type: "validation" } } },
    name: { message: "c", type: "validation" }
  });
});
