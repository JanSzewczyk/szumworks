import type { Member, MemberInput, Template, TemplateInput } from "@szumworks/shared/schemas/team";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { queryClient, unwrap } from "~/lib/query-client";
import { teamQueryOptions, templatesQueryOptions } from "../api/query-options";
import { createTemplate, updateMember } from "../api/team";

type Options = {
  memberId: string;
  projectId: string;
  /** The templates there are now, to tell which one is the new one. */
  templates: Array<Template>;
  onSaved(member: Member): void;
};

/** The member becomes the template, and from now on inherits from it. */
export function useSaveMemberAsTemplate({ memberId, projectId, templates, onSaved }: Options) {
  const { t } = useTranslation("team");

  return useMutation({
    async mutationFn({ input, template }: { input: MemberInput; template: TemplateInput }) {
      const saved = await unwrap(createTemplate(template));
      const created = saved.find((item) => !templates.some((known) => known.id === item.id));
      if (!created) throw new Error(t("templateNotCreated"));
      return unwrap(updateMember(memberId, { ...input, overrides: {}, templateId: created.id }));
    },
    /** Also after a failure: the template may already exist when updating the member failed. */
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: templatesQueryOptions().queryKey }),
        queryClient.invalidateQueries({ queryKey: teamQueryOptions(projectId).queryKey })
      ]),
    onSuccess: onSaved
  });
}
