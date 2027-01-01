import type { ModuleInput } from "@szumworks/shared/schemas/project";
import type { Member } from "@szumworks/shared/schemas/team";
import { MemberRole } from "@szumworks/shared/types/team";
import { inScope } from "@szumworks/shared/utils/member";
import i18next from "i18next";

/** A member who is switched off or whose base is gone cannot take work. */
function available(member: Member): boolean {
  return member.enabled && !member.baseMissing;
}

function missingRoles(hasDeveloper: boolean, hasReviewer: boolean): "both" | "developer" | "reviewer" | null {
  if (!hasDeveloper) return hasReviewer ? "developer" : "both";
  return hasReviewer ? null : "reviewer";
}

/** What keeps each module from taking tasks, or leaves it unclear who takes them. */
export function coverageProblems(modules: Array<ModuleInput>, members: Array<Member>): Array<string> {
  return modules.flatMap((module) => {
    const here = members.filter((member) => available(member) && inScope(member.scope, module.path));
    const developers = here.filter((member) => member.settings.role === MemberRole.DEVELOPER);
    const context = missingRoles(
      developers.length > 0,
      here.some((member) => member.settings.role === MemberRole.REVIEWER)
    );
    if (context) return [i18next.t("team:coverage.missing", { context, module: module.name })];
    return developers.length > 1 && !developers.some((member) => member.isDefault)
      ? [i18next.t("team:coverage.noDefault", { module: module.name })]
      : [];
  });
}
