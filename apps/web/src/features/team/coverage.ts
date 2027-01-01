import { inScope, type Member, MemberRole, type ModuleInput } from "@szumworks/shared";

/** A member who is switched off or whose base is gone cannot take work. */
function available(member: Member): boolean {
  return member.enabled && !member.baseMissing;
}

/** What keeps each module from taking tasks, or leaves it unclear who takes them. */
export function coverageProblems(modules: Array<ModuleInput>, members: Array<Member>): Array<string> {
  return modules.flatMap((module) => {
    const here = members.filter((member) => available(member) && inScope(member.scope, module.path));
    const developers = here.filter((member) => member.settings.role === MemberRole.DEVELOPER);
    const missing = [
      ...(developers.length === 0 ? ["programisty"] : []),
      ...(here.some((member) => member.settings.role === MemberRole.REVIEWER) ? [] : ["recenzenta"])
    ];
    if (missing.length > 0) return [`${module.name}: nie przyjmie zadań, brakuje ${missing.join(" i ")}.`];
    return developers.length > 1 && !developers.some((member) => member.isDefault)
      ? [`${module.name}: kilku programistów, a żaden nie jest domyślny.`]
      : [];
  });
}
