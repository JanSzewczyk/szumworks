/** In the order of the questions they answer. */
export const STATISTICS_VIEWS = ["fixes", "flows", "stops", "configs", "reviewers", "attention", "quality"] as const;

export type StatisticsView = (typeof STATISTICS_VIEWS)[number];

export function parseStatisticsView(value: unknown): StatisticsView {
  return STATISTICS_VIEWS.find((view) => view === value) ?? STATISTICS_VIEWS[0];
}
