import { formatDay } from "@szumworks/shared/i18n/language";
import { expect, test } from "vitest";

const NOW = new Date("2026-03-05T18:00:00");

test("a day is named today, or by its date with the year only when it is another one", () => {
  expect(formatDay("2026-03-05T00:05:00", NOW)).toBe("dzisiaj");
  expect(formatDay("2026-03-04T23:55:00", NOW)).toBe("4 mar");
  expect(formatDay("2025-03-05T12:00:00", NOW)).toBe("5 mar 2025");
});
