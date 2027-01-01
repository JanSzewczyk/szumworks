import { inScope, type Member, MemberRole, type ModuleInput } from "@szumworks/shared";

import { ui } from "~/i18n/index.ts";

/** A member who is switched off or whose base is gone cannot take work. */
function available(member: Member): boolean {
  return member.enabled && !member.baseMissing;
}

/** What keeps each module from taking tasks, or leaves it unclear who takes them. */
export function coverageProblems(modules: Array<ModuleInput>, members: Array<Member>): Array<string> {
  const text = ui().team.coverage;
  return modules.flatMap((module) => {
    const here = members.filter((member) => available(member) && inScope(member.scope, module.path));
    const developers = here.filter((member) => member.settings.role === MemberRole.DEVELOPER);
    const missing = [
      ...(developers.length === 0 ? [text.developer] : []),
      ...(here.some((member) => member.settings.role === MemberRole.REVIEWER) ? [] : [text.reviewer])
    ];
    if (missing.length > 0) return [text.missing(module.name, missing)];
    return developers.length > 1 && !developers.some((member) => member.isDefault) ? [text.noDefault(module.name)] : [];
  });
}
