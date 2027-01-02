import type { AgentCatalog, CatalogEntry } from "@szumworks/shared/schemas/agent-catalog";
import type { Member, MemberOverrides, Template } from "@szumworks/shared/schemas/team";
import type { MemberRole } from "@szumworks/shared/types/team";

/** An agent that the named projects use, each through one member. */
export function template(
  name: string,
  role: MemberRole,
  settings: MemberOverrides = {},
  projects: Array<string> = []
): Template {
  return {
    builtin: null,
    id: name,
    settings: { ...settings, name, role },
    usedIn: projects.map((project) => ({ memberId: `${name}@${project}`, projectId: project, projectName: project }))
  };
}

/** Only what the list reads of a member. */
export function member(templateId: string, projectId: string, values: Partial<Member> = {}): Member {
  return {
    baseMissing: false,
    enabled: true,
    id: `${templateId}@${projectId}`,
    overrides: {},
    projectId,
    scope: { kind: "project" },
    settings: { role: "developer" },
    templateId,
    ...values
  } as Member;
}

/** A subagent that every project can use. */
export function entry(name: string, values: Partial<CatalogEntry> = {}): CatalogEntry {
  return {
    description: "",
    file: name,
    kind: "agent",
    model: null,
    name,
    origin: "plugins",
    projectId: null,
    source: "plugin",
    tools: null,
    ...values
  };
}

/** A catalog with these subagents. */
export function catalog(...names: Array<string>): AgentCatalog {
  return {
    entries: names.map((name) => entry(name)),
    errors: [],
    sources: [],
    unreadPlugins: []
  };
}
