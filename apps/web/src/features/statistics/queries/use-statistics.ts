import type { Statistics, StatisticsFilter } from "@szumworks/shared/schemas/statistics";
import { useSuspenseQuery } from "@tanstack/react-query";
import { live, REFRESH_MS } from "~/lib/query-client";
import { statisticsQueryOptions } from "../api/query-options";

export function useStatistics(filter: StatisticsFilter): Statistics {
  return useSuspenseQuery({ ...statisticsQueryOptions(filter), ...live(REFRESH_MS) }).data;
}
