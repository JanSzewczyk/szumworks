import { MODULE_ROLES } from "@szumworks/shared/constants/team";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Scope, Template, TemplateInput } from "@szumworks/shared/schemas/team";
import { BaseKind, MemberRole } from "@szumworks/shared/types/team";
import i18next from "i18next";

/** More would make a name longer than the card it is on. */
const MAX_TECHNOLOGIES = 3;

export type ProposedMember = {
  /** An existing template, or the one to create for this member. */
  template: { id: string } | { settings: TemplateInput };
  scope: Scope;
  isDefault: boolean;
};

type Role = (typeof MODULE_ROLES)[number];

/** After what its modules are made with; only the first word of `Python, FastAPI`, since a member may have several. */
function nameFor(role: Role, technologies: ReadonlyArray<string>): string {
  const heads = technologies.map((technology) => (technology.split(",")[0] ?? "").trim()).filter(Boolean);
  const label = [...new Set(heads)].slice(0, MAX_TECHNOLOGIES).join(", ");
  return label === ""
    ? i18next.t(`member:proposed.${role}`, { context: "plain" })
    : i18next.t(`member:proposed.${role}`, { label });
}

/** One member per role and agent the scan chose, covering every module it chose it for. An agent that is gone is left out. */
export function proposeTeam(
  project: Project,
  templates: Array<Template>,
  agentNames: ReadonlySet<string>
): Array<ProposedMember> {
  const wanted = new Map<string, { role: Role; base: string; paths: Array<string>; technologies: Array<string> }>();
  for (const { agents, path, technology } of project.modules) {
    for (const role of MODULE_ROLES) {
      const base = agents[role];
      if (!(base && agentNames.has(base))) continue;
      const key = `${role}|${base}`;
      const known = wanted.get(key) ?? { base, paths: [], role, technologies: [] };
      known.paths.push(path);
      known.technologies.push(technology);
      wanted.set(key, known);
    }
  }
  /** Who checks the whole app comes after everyone who works on its parts. */
  const members = [...wanted.values()].sort(
    (a, b) => Number(a.role === MemberRole.QA) - Number(b.role === MemberRole.QA)
  );

  return members.map(({ role, base, paths, technologies }) => {
    const template = templates.find(({ settings }) => settings.role === role && settings.base?.ref === base);
    return {
      isDefault: role === MemberRole.DEVELOPER,
      scope: paths.length === project.modules.length ? { kind: "project" } : { kind: "modules", paths },
      template: template
        ? { id: template.id }
        : { settings: { base: { kind: BaseKind.AGENT, ref: base }, name: nameFor(role, technologies), role } }
    };
  });
}
