import type { ScanSource } from "@szumworks/shared/schemas/project";
import { expect, test } from "vitest";

import { sourceOf } from "./scan-source";

const SOURCES: Array<ScanSource> = [
  { field: "gate", file: "apps/api/Makefile", line: 7, module: "apps/api", replaces: null, value: "make test" }
];

test("finds the place a value was read in", () => {
  expect(sourceOf(SOURCES, "gate", "apps/api", " make test ")).toBe("apps/api/Makefile:7");
});

test.each([
  { field: "gate", module: "apps/api", value: "make test-all" },
  { field: "gate", module: null, value: "make test" },
  { field: "start", module: "apps/api", value: "make test" }
] as const)("has none for $value of $module as $field", ({ field, module, value }) => {
  expect(sourceOf(SOURCES, field, module, value)).toBeNull();
});
