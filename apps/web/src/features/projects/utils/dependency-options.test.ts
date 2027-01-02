import { expect, test } from "vitest";

import { dependencyOptions } from "./dependency-options";

const MODULES = [
  { name: "web", path: "apps/web" },
  { name: " ui ", path: " packages/ui " },
  { name: "", path: "packages/shared" },
  { name: "new one", path: "" }
];

test("offers the other modules that have a path, by name", () => {
  expect(dependencyOptions(MODULES, 0, ["packages/ui"])).toEqual([
    { name: "ui", path: "packages/ui" },
    { name: "packages/shared", path: "packages/shared" }
  ]);
});

test("keeps what is chosen but is no module any more", () => {
  expect(dependencyOptions([{ name: "web", path: "." }], 0, ["packages/gone"])).toEqual([
    { name: "packages/gone", path: "packages/gone" }
  ]);
});
