import type { ProjectActivity } from "@szumworks/shared/schemas/activity";
import { describe, expect, test } from "vitest";

import { busiestWeek, eventDay, totals, weekRows } from "./activity";

const WEEKS = ["2026-12-21T00:00:00.000Z", "2026-12-28T00:00:00.000Z"];

const ACTIVITY: ProjectActivity = {
  checks: [1, 2],
  commits: [3, 4],
  events: [],
  gateStartedAt: null,
  projectId: "store",
  tasks: [0, 5]
};

describe("activity", () => {
  test("lays the numbers out by week and adds them up", () => {
    const rows = weekRows(WEEKS, ACTIVITY);

    expect(rows[1]).toEqual({ checks: 2, commits: 4, start: WEEKS[1], tasks: 5 });
    expect(totals(rows)).toEqual({ checks: 3, commits: 7, tasks: 5 });
    expect(busiestWeek([rows])).toBe(11);
  });

  test("draws nothing for unread commits or a project not counted yet", () => {
    expect(totals(weekRows(WEEKS, { ...ACTIVITY, commits: null })).commits).toBe(0);
    expect(busiestWeek([weekRows(WEEKS, undefined)])).toBe(1);
  });

  test("tells today, yesterday and earlier apart by the calendar", () => {
    const now = new Date(2027, 0, 1, 0, 30);

    expect(eventDay(new Date(2027, 0, 1, 0, 1).toISOString(), now)).toBe("today");
    expect(eventDay(new Date(2026, 11, 31, 23, 59).toISOString(), now)).toBe("yesterday");
    expect(eventDay(new Date(2026, 11, 30, 12).toISOString(), now)).toBe("earlier");
  });
});
