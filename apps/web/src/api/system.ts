import { ApiPath, type Result, type SystemStatus, SystemStatusSchema } from "@szumworks/shared";

import { request } from "./request.ts";

export function getSystemStatus(signal?: AbortSignal): Promise<Result<SystemStatus>> {
  return request("System status", ApiPath.SYSTEM_STATUS, (body) => SystemStatusSchema.parse(body), { signal });
}
