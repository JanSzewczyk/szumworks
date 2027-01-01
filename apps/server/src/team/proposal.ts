import {
  BaseKind,
  MemberRole,
  type Profile,
  type Project,
  type Scope,
  type Template,
  type TemplateInput
} from "@szumworks/shared";

const QA_BASE = "qa-team:qa-engineer";

export type ProposedMember = {
  /** An existing template, or the one to create for this member. */
  template: { id: string } | { settings: TemplateInput };
  scope: Scope;
  isDefault: boolean;
};

/**
 * One member per role and base, covering every module that needs it, plus one QA for the project. A module's
 * `capabilities.yml` may name the agent that implements it; a skill there runs a whole team, so it is not a member.
 */
export function proposeTeam(
  project: Project,
  profiles: Array<Profile>,
  templates: Array<Template>,
  agentNames: ReadonlySet<string>
): Array<ProposedMember> {
  const wanted = new Map<string, { role: MemberRole; base: string; name: string; paths: Array<string> }>();
  for (const module of project.modules) {
    const team = profiles.find((profile) => profile.id === module.profileId)?.team ?? [];
    for (const member of team) {
      const named = module.implementer?.startsWith("agent:") ? module.implementer.slice("agent:".length) : null;
      const base = member.role === MemberRole.DEVELOPER && named && agentNames.has(named) ? named : member.base;
      const key = `${member.role}|${base}`;
      const known = wanted.get(key);
      if (known) known.paths.push(module.path);
      else wanted.set(key, { role: member.role, base, name: member.name, paths: [module.path] });
    }
  }
  if (wanted.size === 0) return [];
  wanted.set("qa", { role: MemberRole.QA, base: QA_BASE, name: "QA", paths: project.modules.map((m) => m.path) });

  return [...wanted.values()].map(({ role, base, name, paths }) => {
    const template = templates.find(({ settings }) => settings.role === role && settings.base?.ref === base);
    return {
      template: template
        ? { id: template.id }
        : { settings: { name, role, base: { kind: BaseKind.AGENT, ref: base } } },
      scope: paths.length === project.modules.length ? { kind: "project" } : { kind: "modules", paths },
      isDefault: role === MemberRole.DEVELOPER
    };
  });
}
