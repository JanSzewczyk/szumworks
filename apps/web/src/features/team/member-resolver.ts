import type { Limits, MemberInput, Template } from "@szumworks/shared/schemas/team";
import { resolveMember, settingsProblems } from "@szumworks/shared/utils/member";
import i18next from "i18next";
import type { Resolver } from "react-hook-form";

import { fieldErrors, type Issue } from "~/components/form-errors";

/** A member is judged by what it resolves to, not only by what is set on it. */
export function memberResolver(limits: Limits, templates: Array<Template>): Resolver<MemberInput> {
  return (input) => {
    const template = templates.find((item) => item.id === input.templateId)?.settings ?? null;
    const issues: Array<Issue> = settingsProblems(resolveMember(limits, template, input.overrides).settings).map(
      (message) => ({ field: "overrides", message })
    );
    if (input.scope.kind === "modules" && input.scope.paths.length === 0) {
      issues.push({ field: "scope", message: i18next.t("team:chooseModule") });
    }
    return issues.length > 0 ? { errors: fieldErrors<MemberInput>(issues), values: {} } : { errors: {}, values: input };
  };
}
