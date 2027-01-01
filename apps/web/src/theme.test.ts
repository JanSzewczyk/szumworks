import { expect, test } from "vitest";

import { isDark, parseTheme, Theme } from "./theme.ts";

test.each([
  [Theme.DARK, false, true],
  [Theme.DARK, true, true],
  [Theme.LIGHT, false, false],
  [Theme.LIGHT, true, false],
  [Theme.SYSTEM, false, false],
  [Theme.SYSTEM, true, true]
])("%s with a dark system: %s", (theme, systemIsDark, dark) => {
  expect(isDark(theme, systemIsDark)).toBe(dark);
});

test.each([[null], ["sepia"], [""]])("a stored %j follows the system", (value) => {
  expect(parseTheme(value)).toBe(Theme.SYSTEM);
});

test("a stored choice is kept", () => {
  expect(parseTheme("dark")).toBe(Theme.DARK);
});
