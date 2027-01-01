import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import {
  type FactoryLimits,
  type FactoryState,
  FactoryStateSchema,
  type Service
} from "@szumworks/shared/schemas/factory";
import { type Project, ProjectSchema } from "@szumworks/shared/schemas/project";
import {
  type Routine,
  RoutineListSchema,
  RoutineSchema,
  type RoutineSettings
} from "@szumworks/shared/schemas/routine";
import { type Run, RunSchema } from "@szumworks/shared/schemas/run";
import type { RoutineKind } from "@szumworks/shared/types/routine";

import { request } from "~/lib/request";

function projectPath(projectId: string): string {
  return `${ApiPath.PROJECTS}/${encodeURIComponent(projectId)}`;
}

function parseState(body: unknown): FactoryState {
  return FactoryStateSchema.parse(body);
}

export function getFactory(): Promise<Result<FactoryState>> {
  return request("Factory", ApiPath.FACTORY, parseState);
}

export function switchFactory(enabled: boolean): Promise<Result<FactoryState>> {
  return request("Factory", `${ApiPath.FACTORY}/switch`, parseState, { body: { enabled }, method: "PUT" });
}

export function saveFactoryLimits(limits: FactoryLimits): Promise<Result<FactoryState>> {
  return request("Factory limits", `${ApiPath.FACTORY}/limits`, parseState, { body: limits, method: "PUT" });
}

/** What the foreman does in a project: the project's switch and its lines. */
export function setService(projectId: string, service: Service): Promise<Result<Project>> {
  return request("Project", `${projectPath(projectId)}/service`, (body) => ProjectSchema.parse(body), {
    body: service,
    method: "PUT"
  });
}

export function listRoutines(): Promise<Result<Array<Routine>>> {
  return request("Routines", ApiPath.ROUTINES, (body) => RoutineListSchema.parse(body));
}

export function configureRoutine(
  projectId: string,
  kind: RoutineKind,
  settings: RoutineSettings
): Promise<Result<Routine>> {
  return request("Routine", `${projectPath(projectId)}/routines/${kind}`, (body) => RoutineSchema.parse(body), {
    body: settings,
    method: "PUT"
  });
}

export function runRoutine(projectId: string, kind: RoutineKind): Promise<Result<Run>> {
  return request("Run", `${projectPath(projectId)}/routines/${kind}/run`, (body) => RunSchema.parse(body), {
    method: "POST"
  });
}
