import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import { type WorkItem, WorkListSchema } from "@szumworks/shared/schemas/work";

import { request } from "~/lib/request";

function parseList(body: unknown): Array<WorkItem> {
  return WorkListSchema.parse(body);
}

export function listWork(): Promise<Result<Array<WorkItem>>> {
  return request("Work", ApiPath.WORK, parseList);
}

/** Replaces everything that was fixed before; no keys give the automatic order back. */
export function saveWorkOrder(keys: Array<string>): Promise<Result<Array<WorkItem>>> {
  return request("Order of work", `${ApiPath.WORK}/order`, parseList, { body: { keys }, method: "PUT" });
}
