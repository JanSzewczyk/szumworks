import { useQuery } from "@tanstack/react-query";
import { memberStatisticsQueryOptions } from "../api/query-options";

export function useMemberStatistics(memberId: string) {
  return useQuery({ ...memberStatisticsQueryOptions(memberId), refetchOnMount: true });
}
