import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import {
  type ActivityOverview,
  ActivityOverviewSchema,
  type RepositoryDetails,
  RepositoryDetailsSchema
} from "@szumworks/shared/schemas/activity";

import { request } from "~/lib/request";

export function getActivityOverview(signal?: AbortSignal): Promise<Result<ActivityOverview>> {
  return request("Activity", ApiPath.PROJECTS_OVERVIEW, (body) => ActivityOverviewSchema.parse(body), { signal });
}

export function getRepositoryDetails(id: string, signal?: AbortSignal): Promise<Result<RepositoryDetails>> {
  return request(
    "Repository details",
    `${ApiPath.PROJECTS}/${encodeURIComponent(id)}/github`,
    (body) => RepositoryDetailsSchema.parse(body),
    { signal }
  );
}
