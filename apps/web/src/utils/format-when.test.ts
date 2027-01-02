import { expect, test } from "vitest";

import { formatPlanned, formatWhen } from "./format-when";

test("tells today, yesterday and earlier apart by the calendar", () => {
  const now = new Date(2027, 0, 1, 0, 30);

  expect(formatWhen(new Date(2027, 0, 1, 0, 1).toISOString(), now)).toBe("dziś o 00:01");
  expect(formatWhen(new Date(2026, 11, 31, 23, 59).toISOString(), now)).toBe("wczoraj o 23:59");
  expect(formatWhen(new Date(2026, 11, 31, 23, 59).toISOString(), now, { short: true })).toBe("wczoraj");
  expect(formatWhen(new Date(2026, 11, 30, 12).toISOString(), now)).toBe("30 gru 2026");
});

test("names when something is planned, and not an hour that has passed", () => {
  const evening = new Date(2026, 11, 31, 21, 30);

  expect(formatPlanned(new Date(2026, 11, 31, 21, 52).toISOString(), evening)).toBe("21:52");
  expect(formatPlanned(new Date(2027, 0, 1, 6).toISOString(), evening)).toBe("jutro 06:00");
  expect(formatPlanned(new Date(2027, 0, 2, 6).toISOString(), evening)).toBe("2 sty 2027");
  expect(formatPlanned(evening.toISOString(), evening)).toBe("wkrótce");
  expect(formatPlanned(new Date(2026, 11, 31, 21, 29).toISOString(), evening)).toBe("wkrótce");
});
