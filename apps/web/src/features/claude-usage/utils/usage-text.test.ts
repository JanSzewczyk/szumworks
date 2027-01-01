import type { ClaudeLimit } from "@szumworks/shared/schemas/claude-usage";
import { expect, test } from "vitest";

import { initials } from "~/utils/initials";
import { formatMoney, headlineLimits, limitLabel, timeLeft } from "./usage-text";

function limit(kind: string, scope: string | null = null): ClaudeLimit {
  return { kind, percent: 10, resetsAt: null, scope, severity: "normal" };
}

const NOW = Date.parse("2027-01-01T20:00:00Z");

test("the header shows the session first, then the week, whatever order Claude sent", () => {
  const limits = [limit("weekly_scoped", "Opus"), limit("weekly_all"), limit("session")];

  expect(headlineLimits(limits).map(({ kind }) => kind)).toEqual(["session", "weekly_all"]);
});

test("the header shows the first limit when it knows none of them", () => {
  expect(headlineLimits([limit("monthly"), limit("yearly")]).map(({ kind }) => kind)).toEqual(["monthly"]);
  expect(headlineLimits([])).toEqual([]);
});

test.each([
  [limit("session"), "Limit 5-godzinny"],
  [limit("weekly_all"), "Limit tygodniowy"],
  [limit("weekly_scoped", "Opus"), "Limit tygodniowy: Opus"],
  [limit("monthly_new", "Opus"), "monthly new · Opus"]
])("names a limit", (value, label) => {
  expect(limitLabel(value)).toBe(label);
});

test.each([
  ["2027-01-01T20:20:30Z", "21 min"],
  ["2027-01-01T21:00:00Z", "1 h"],
  ["2027-01-02T19:59:00Z", "23 h 59 min"],
  ["2027-01-07T18:00:00Z", "5 d 22 h"],
  ["2027-01-01T20:00:00Z", null],
  ["2027-01-01T19:00:00Z", null]
])("time left until %s", (resetsAt, left) => {
  expect(timeLeft(resetsAt, NOW)).toBe(left);
});

test("amounts come in the currency's minor units", () => {
  expect(formatMoney(1250, "USD")).toMatch(/^12,50\s(USD|\$)$/);
  expect(formatMoney(1250, "JPY")).toMatch(/^1250\s(JPY|¥)$/);
});

test.each([
  ["Jan Szewczyk", "JS"],
  ["Jan Robert Szewczyk", "JS"],
  ["octocat", "O"],
  ["  ", ""]
])("initials of %j", (name, expected) => {
  expect(initials(name)).toBe(expected);
});
