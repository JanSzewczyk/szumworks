import type { StatisticsFilter } from "@szumworks/shared/schemas/statistics";
import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { getMemberStatistics, getStatistics } from "./statistics";

export function statisticsQueryOptions(filter: StatisticsFilter) {
  return queryOptions({ queryFn: () => unwrap(getStatistics(filter)), queryKey: ["statistics", filter] });
}

export function memberStatisticsQueryOptions(id: string) {
  return queryOptions({
    meta: { isExtra: true },
    queryFn: () => unwrap(getMemberStatistics(id)),
    queryKey: ["member-statistics", id]
  });
}
