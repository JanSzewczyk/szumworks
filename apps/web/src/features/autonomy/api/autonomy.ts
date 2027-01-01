import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import { type Autonomy, AutonomySchema, type ProjectAutonomyInput } from "@szumworks/shared/schemas/autonomy";
import { type ContainerSettings, type ContainerState, ContainerStateSchema } from "@szumworks/shared/schemas/container";
import {
  type DiscoverySettings,
  type Improvement,
  ImprovementListSchema,
  type ProjectDiscovery,
  ProjectDiscoveryListSchema
} from "@szumworks/shared/schemas/improvement";

import { request } from "~/lib/request";

/** The conditions are read from GitHub, for every project. */
const GITHUB_TIMEOUT_MS = 120_000;

function parseAutonomy(body: unknown): Autonomy {
  return AutonomySchema.parse(body);
}

export function getAutonomy(): Promise<Result<Autonomy>> {
  return request("Autonomy", ApiPath.AUTONOMY, parseAutonomy, { timeoutMs: GITHUB_TIMEOUT_MS });
}

/** The one switch over all projects. */
export function switchAutonomy(isAllowed: boolean): Promise<Result<unknown>> {
  return request("Autonomy", `${ApiPath.AUTONOMY}/switch`, (body) => body, { body: { isAllowed }, method: "PUT" });
}

export function configureAutonomy(projectId: string, input: ProjectAutonomyInput): Promise<Result<unknown>> {
  return request("Autonomy", `${ApiPath.AUTONOMY}/projects/${encodeURIComponent(projectId)}`, (body) => body, {
    body: input,
    method: "PUT",
    timeoutMs: GITHUB_TIMEOUT_MS
  });
}

export function getContainer(): Promise<Result<ContainerState>> {
  return request("Container", ApiPath.CONTAINER, (body) => ContainerStateSchema.parse(body));
}

export function saveContainer(settings: ContainerSettings): Promise<Result<ContainerState>> {
  return request("Container", ApiPath.CONTAINER, (body) => ContainerStateSchema.parse(body), {
    body: settings,
    method: "PUT"
  });
}

export function listDiscovery(): Promise<Result<Array<ProjectDiscovery>>> {
  return request("Discovery", ApiPath.DISCOVERY, (body) => ProjectDiscoveryListSchema.parse(body));
}

export function configureDiscovery(projectId: string, settings: DiscoverySettings): Promise<Result<unknown>> {
  return request("Discovery", `${ApiPath.DISCOVERY}/${encodeURIComponent(projectId)}`, (body) => body, {
    body: settings,
    method: "PUT"
  });
}

export function listImprovements(): Promise<Result<Array<Improvement>>> {
  return request("Proposals", ApiPath.IMPROVEMENTS, (body) => ImprovementListSchema.parse(body));
}

/** Accepted, its card is ready to work on. Rejected, the card goes and the proposal is remembered. */
export function answerImprovement(id: string, isAccepted: boolean): Promise<Result<unknown>> {
  return request("Proposal", `${ApiPath.IMPROVEMENTS}/${encodeURIComponent(id)}/answer`, (body) => body, {
    body: { isAccepted },
    method: "POST"
  });
}
