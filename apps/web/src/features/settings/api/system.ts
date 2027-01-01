import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import { type SystemStatus, SystemStatusSchema } from "@szumworks/shared/schemas/system-status";

import { request } from "~/lib/request";

export function getSystemStatus(signal?: AbortSignal): Promise<Result<SystemStatus>> {
  return request("System status", ApiPath.SYSTEM_STATUS, (body) => SystemStatusSchema.parse(body), { signal });
}
