import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import { type Check, CheckListSchema, CheckSchema, type CheckSettings } from "@szumworks/shared/schemas/check";
import type { CheckKind } from "@szumworks/shared/types/check";

import { request } from "~/lib/request";

function projectPath(projectId: string): string {
  return `${ApiPath.PROJECTS}/${encodeURIComponent(projectId)}`;
}

export function listChecks(signal?: AbortSignal): Promise<Result<Array<Check>>> {
  return request("Checks", ApiPath.CHECKS, (body) => CheckListSchema.parse(body), { signal });
}

export function configureCheck(projectId: string, kind: CheckKind, settings: CheckSettings): Promise<Result<Check>> {
  return request("Check", `${projectPath(projectId)}/checks/${kind}`, (body) => CheckSchema.parse(body), {
    body: settings,
    method: "PUT"
  });
}

export function runCheck(projectId: string, kind: CheckKind): Promise<Result<Check>> {
  return request("Check", `${projectPath(projectId)}/checks/${kind}/run`, (body) => CheckSchema.parse(body), {
    method: "POST"
  });
}

export function setGuard(projectId: string, enabled: boolean): Promise<Result<Array<Check>>> {
  return request("Guard", `${projectPath(projectId)}/guard`, (body) => CheckListSchema.parse(body), {
    body: { enabled },
    method: "PUT"
  });
}
