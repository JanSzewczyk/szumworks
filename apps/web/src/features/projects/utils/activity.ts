import type { ProjectActivity } from "@szumworks/shared/schemas/activity";

import { SERIES, type Series } from "../constants/activity";

export type WeekRow = Record<Series, number> & { start: string };

export function weekRows(weeks: ReadonlyArray<string>, activity: ProjectActivity | undefined): Array<WeekRow> {
  return weeks.map((start, index) => ({
    checks: activity?.checks[index] ?? 0,
    commits: activity?.commits?.[index] ?? 0,
    start,
    tasks: activity?.tasks[index] ?? 0
  }));
}

export function totals(rows: ReadonlyArray<WeekRow>): Record<Series, number> {
  function sum(series: Series): number {
    return rows.reduce((total, row) => total + row[series], 0);
  }
  return { checks: sum("checks"), commits: sum("commits"), tasks: sum("tasks") };
}

/** The tallest bar of any project, so rows share one scale and a busy project looks busy. */
export function busiestWeek(rows: ReadonlyArray<ReadonlyArray<WeekRow>>): number {
  const heights = rows.flat().map((row) => SERIES.reduce((total, series) => total + row[series], 0));
  return Math.max(1, ...heights);
}

export const EventDay = { EARLIER: "earlier", TODAY: "today", YESTERDAY: "yesterday" } as const;

export type EventDay = (typeof EventDay)[keyof typeof EventDay];

export function eventDay(at: string, now: Date): EventDay {
  const day = new Date(at).toDateString();
  if (day === now.toDateString()) return EventDay.TODAY;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return day === yesterday.toDateString() ? EventDay.YESTERDAY : EventDay.EARLIER;
}
