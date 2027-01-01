import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import {
  type AgentCatalog,
  AgentCatalogSchema,
  type NameFinding,
  NameFindingListSchema
} from "@szumworks/shared/schemas/agent-catalog";
import {
  type Limits,
  LimitsSchema,
  type Member,
  type MemberInput,
  MemberListSchema,
  MemberSchema,
  type Template,
  type TemplateInput,
  TemplateListSchema
} from "@szumworks/shared/schemas/team";

import { request } from "~/lib/request";

function teamPath(projectId: string): string {
  return `${ApiPath.PROJECTS}/${encodeURIComponent(projectId)}/team`;
}

function memberPath(id: string): string {
  return `${ApiPath.MEMBERS}/${encodeURIComponent(id)}`;
}

function templatePath(id: string): string {
  return `${ApiPath.TEMPLATES}/${encodeURIComponent(id)}`;
}

export function getAgentCatalog(signal?: AbortSignal): Promise<Result<AgentCatalog>> {
  return request("Agent catalog", ApiPath.AGENT_CATALOG, (body) => AgentCatalogSchema.parse(body), { signal });
}

export function getNameCheck(signal?: AbortSignal): Promise<Result<Array<NameFinding>>> {
  return request("Name check", ApiPath.NAME_CHECK, (body) => NameFindingListSchema.parse(body), { signal });
}

export function getTeam(projectId: string, signal?: AbortSignal): Promise<Result<Array<Member>>> {
  return request("Team", teamPath(projectId), (body) => MemberListSchema.parse(body), { signal });
}

export function proposeTeam(projectId: string): Promise<Result<Array<Member>>> {
  return request("Team", `${teamPath(projectId)}/proposal`, (body) => MemberListSchema.parse(body), {
    method: "POST"
  });
}

/** Adds the specialist who turns issues into ideas, from its template. */
export function addTriage(projectId: string): Promise<Result<Member>> {
  return request("Member", `${teamPath(projectId)}/triage`, (body) => MemberSchema.parse(body), { method: "POST" });
}

/** Adds the member who looks for improvements, and gives the routine to them. */
export function addHunter(projectId: string): Promise<Result<Member>> {
  return request("Member", `${teamPath(projectId)}/hunter`, (body) => MemberSchema.parse(body), { method: "POST" });
}

/** Adds who is missing to prepare features: an architect, a plan reviewer, researchers and a verifier. */
export function addCrew(projectId: string): Promise<Result<Array<Member>>> {
  return request("Team", `${teamPath(projectId)}/crew`, (body) => MemberListSchema.parse(body), { method: "POST" });
}

export function createMember(projectId: string, input: MemberInput): Promise<Result<Member>> {
  return request("Member", teamPath(projectId), (body) => MemberSchema.parse(body), { body: input, method: "POST" });
}

export function updateMember(id: string, input: MemberInput): Promise<Result<Member>> {
  return request("Member", memberPath(id), (body) => MemberSchema.parse(body), { body: input, method: "PUT" });
}

export function removeMember(id: string): Promise<Result<unknown>> {
  return request("Member", memberPath(id), (body) => body, { method: "DELETE" });
}

export function listTemplates(signal?: AbortSignal): Promise<Result<Array<Template>>> {
  return request("Templates", ApiPath.TEMPLATES, (body) => TemplateListSchema.parse(body), { signal });
}

export function createTemplate(input: TemplateInput): Promise<Result<Array<Template>>> {
  return request("Template", ApiPath.TEMPLATES, (body) => TemplateListSchema.parse(body), {
    body: input,
    method: "POST"
  });
}

export function updateTemplate(id: string, input: TemplateInput): Promise<Result<Array<Template>>> {
  return request("Template", templatePath(id), (body) => TemplateListSchema.parse(body), {
    body: input,
    method: "PUT"
  });
}

export function removeTemplate(id: string): Promise<Result<Array<Template>>> {
  return request("Template", templatePath(id), (body) => TemplateListSchema.parse(body), { method: "DELETE" });
}

export function getMemberDefaults(signal?: AbortSignal): Promise<Result<Limits>> {
  return request("Member defaults", ApiPath.MEMBER_DEFAULTS, (body) => LimitsSchema.parse(body), { signal });
}

export function saveMemberDefaults(limits: Limits): Promise<Result<Limits>> {
  return request("Member defaults", ApiPath.MEMBER_DEFAULTS, (body) => LimitsSchema.parse(body), {
    body: limits,
    method: "PUT"
  });
}

/** Saves the settings of an earlier version as the newest one. */
export function restoreVersion(id: string, version: number): Promise<Result<Member>> {
  const path = `${memberPath(id)}/versions/${version}/restore`;
  return request("Member", path, (body) => MemberSchema.parse(body), { body: {}, method: "POST" });
}
