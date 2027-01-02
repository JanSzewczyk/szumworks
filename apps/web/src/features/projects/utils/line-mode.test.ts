import { expect, test } from "vitest";

import { lineMode, withLevels, withLineMode } from "./line-mode";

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

test("new levels leave the switches of the lines as they are", () => {
  const off = { enabled: false, level: 0 };
  const on = { enabled: true, level: 0 };
  expect(
    withLevels(
      { discovery: on, features: off, maintenance: on },
      { discovery: { enabled: false, level: 1 }, features: { enabled: true, level: 1 }, maintenance: on }
    )
  ).toEqual({ discovery: { enabled: true, level: 1 }, features: { enabled: false, level: 1 }, maintenance: on });
});
