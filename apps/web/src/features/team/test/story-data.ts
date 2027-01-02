import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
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

/** A catalog with these subagents, which every project can use. */
export function catalog(...names: Array<string>): AgentCatalog {
  return {
    entries: names.map((name) => ({
      description: "",
      file: name,
      kind: "agent",
      model: null,
      name,
      origin: "plugins",
      projectId: null,
      source: "plugin",
      tools: null
    })),
    errors: [],
    sources: [],
    unreadPlugins: []
  };
}
