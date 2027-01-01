import { ApiPath } from "@szumworks/shared/api";
import type { Result } from "@szumworks/shared/service-error";
import { type SystemStatus, SystemStatusSchema } from "@szumworks/shared/system-status";

import { request } from "./request";

export function getSystemStatus(signal?: AbortSignal): Promise<Result<SystemStatus>> {
  return request("System status", ApiPath.SYSTEM_STATUS, (body) => SystemStatusSchema.parse(body), { signal });
}
