import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import { type EditedFlow, EditedFlowSchema, type FlowInput } from "@szumworks/shared/schemas/flow";
import type { RunFlow } from "@szumworks/shared/types/flow";
import { z } from "zod";

import { request } from "~/lib/request";

const FlowListSchema = z.array(EditedFlowSchema);

export function listFlows(): Promise<Result<Array<EditedFlow>>> {
  return request("Flows", ApiPath.FLOWS, (body) => FlowListSchema.parse(body));
}

export function saveFlow(flow: RunFlow, input: FlowInput): Promise<Result<EditedFlow>> {
  return request("Flow", `${ApiPath.FLOWS}/${flow}`, (body) => EditedFlowSchema.parse(body), {
    body: input,
    method: "PUT"
  });
}

export function restoreFlow(flow: RunFlow, version: number): Promise<Result<EditedFlow>> {
  return request("Flow", `${ApiPath.FLOWS}/${flow}/restore`, (body) => EditedFlowSchema.parse(body), {
    body: { version },
    method: "POST"
  });
}
