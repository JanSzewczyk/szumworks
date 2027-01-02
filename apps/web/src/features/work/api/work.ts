import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import { type WorkItem, WorkListSchema } from "@szumworks/shared/schemas/work";

import { request } from "~/lib/request";

export function listWork(): Promise<Result<Array<WorkItem>>> {
  return request("Work", ApiPath.WORK, (body) => WorkListSchema.parse(body));
}
