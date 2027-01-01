import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import { type Outcome, type OutcomeInput, OutcomeSchema } from "@szumworks/shared/schemas/run";
import {
  type MemberStatistics,
  MemberStatisticsSchema,
  type Statistics,
  type StatisticsFilter,
  StatisticsSchema
} from "@szumworks/shared/schemas/statistics";

import { request } from "~/lib/request";

export function getStatistics(filter: StatisticsFilter): Promise<Result<Statistics>> {
  const query = new URLSearchParams(
    Object.entries(filter).flatMap(([key, value]) => (value === undefined ? [] : [[key, String(value)]]))
  ).toString();
  const path = query ? `${ApiPath.STATISTICS}?${query}` : ApiPath.STATISTICS;
  return request("Statistics", path, (body) => StatisticsSchema.parse(body));
}

export function getMemberStatistics(id: string): Promise<Result<MemberStatistics>> {
  const path = `${ApiPath.STATISTICS}/members/${encodeURIComponent(id)}`;
  return request("Statistics", path, (body) => MemberStatisticsSchema.parse(body));
}

/** What the user knows about a merged change: a bug found in it, or that it was reverted. */
export function markOutcome(runId: string, input: OutcomeInput): Promise<Result<Outcome>> {
  const path = `${ApiPath.RUNS}/${encodeURIComponent(runId)}/outcome`;
  return request("Outcome", path, (body) => OutcomeSchema.parse(body), { body: input, method: "PUT" });
}
