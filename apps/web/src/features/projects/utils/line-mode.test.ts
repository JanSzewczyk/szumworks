import { expect, test } from "vitest";

import { lineMode, withLineMode } from "./line-mode";

test.each([
  [{ enabled: false, level: 1 }, "off"],
  [{ enabled: true, level: 0 }, "0"],
  [{ enabled: true, level: 1 }, "1"]
])("reads %j as %s", (line, mode) => {
  expect(lineMode(line)).toBe(mode);
});

test("a line switched off keeps its level", () => {
  expect(withLineMode({ enabled: true, level: 1 }, "off")).toEqual({ enabled: false, level: 1 });
});

test("choosing a level switches the line on", () => {
  expect(withLineMode({ enabled: false, level: 1 }, "0")).toEqual({ enabled: true, level: 0 });
});
