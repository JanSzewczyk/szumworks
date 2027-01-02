import { expect, test } from "vitest";

import { formatWhen } from "./format-when";

test("tells today, yesterday and earlier apart by the calendar", () => {
  const now = new Date(2027, 0, 1, 0, 30);

  expect(formatWhen(new Date(2027, 0, 1, 0, 1).toISOString(), now)).toBe("dziś o 00:01");
  expect(formatWhen(new Date(2026, 11, 31, 23, 59).toISOString(), now)).toBe("wczoraj o 23:59");
  expect(formatWhen(new Date(2026, 11, 31, 23, 59).toISOString(), now, { short: true })).toBe("wczoraj");
  expect(formatWhen(new Date(2026, 11, 30, 12).toISOString(), now)).toBe("30 gru 2026");
});
