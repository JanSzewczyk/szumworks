import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import { type Profile, ProfileListSchema } from "@szumworks/shared/schemas/profile";
import {
  type GateRun,
  GateRunListSchema,
  GateRunSchema,
  type GateRunSummary,
  type Project,
  type ProjectDetails,
  ProjectDetailsSchema,
  type ProjectInput,
  ProjectListSchema,
  ProjectSchema,
  type ScanResult,
  ScanResultSchema
} from "@szumworks/shared/schemas/project";

import { request } from "~/lib/request";

const CLONE_TIMEOUT_MS = 11 * 60_000;
/** The server answers a removal only after a running gate ends, however long its commands take. */
const REMOVE_TIMEOUT_MS = 2 * 60 * 60_000;

function projectPath(id: string): string {
  return `${ApiPath.PROJECTS}/${encodeURIComponent(id)}`;
}

export function listProjects(signal?: AbortSignal): Promise<Result<Array<Project>>> {
  return request("Projects", ApiPath.PROJECTS, (body) => ProjectListSchema.parse(body), { signal });
}

export function getProject(id: string, signal?: AbortSignal): Promise<Result<ProjectDetails>> {
  return request("Project", projectPath(id), (body) => ProjectDetailsSchema.parse(body), { signal });
}

export function scanRepository(path: string, branch?: string): Promise<Result<ScanResult>> {
  return request("Scan", ApiPath.PROJECT_SCAN, (body) => ScanResultSchema.parse(body), {
    body: { branch, path },
    method: "POST"
  });
}

export function cloneRepository(url: string, targetPath: string): Promise<Result<ScanResult>> {
  return request("Clone", ApiPath.PROJECT_CLONE, (body) => ScanResultSchema.parse(body), {
    body: { targetPath, url },
    method: "POST",
    timeoutMs: CLONE_TIMEOUT_MS
  });
}

export function createProject(input: ProjectInput): Promise<Result<Project>> {
  return request("Project", ApiPath.PROJECTS, (body) => ProjectSchema.parse(body), { body: input, method: "POST" });
}

export function updateProject(id: string, input: ProjectInput): Promise<Result<Project>> {
  return request("Project", projectPath(id), (body) => ProjectSchema.parse(body), { body: input, method: "PUT" });
}

export function removeProject(id: string): Promise<Result<unknown>> {
  return request("Project", projectPath(id), (body) => body, {
    method: "DELETE",
    timeoutMs: REMOVE_TIMEOUT_MS
  });
}

export function listGateRuns(id: string, signal?: AbortSignal): Promise<Result<Array<GateRunSummary>>> {
  return request("Gate runs", `${projectPath(id)}/gate-runs`, (body) => GateRunListSchema.parse(body), { signal });
}

export function startGateRun(id: string): Promise<Result<GateRun>> {
  return request("Gate run", `${projectPath(id)}/gate-runs`, (body) => GateRunSchema.parse(body), { method: "POST" });
}

export function listProfiles(signal?: AbortSignal): Promise<Result<Array<Profile>>> {
  return request("Profiles", ApiPath.PROFILES, (body) => ProfileListSchema.parse(body), { signal });
}

export function saveProfile(profile: Profile): Promise<Result<Array<Profile>>> {
  return request(
    "Profile",
    `${ApiPath.PROFILES}/${encodeURIComponent(profile.id)}`,
    (body) => ProfileListSchema.parse(body),
    { body: profile, method: "PUT" }
  );
}
