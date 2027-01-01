import { toast } from "@szum-tech/design-system";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Limits, Member, MemberInput, Template, TemplateInput } from "@szumworks/shared/schemas/team";
import { MemberRole } from "@szumworks/shared/types/team";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { ConfirmButton } from "~/components/ui/confirm-button";
import { createMember, createTemplate, removeMember, updateMember } from "../api/team";

import { MemberState } from "../components/member-card";
import { MemberForm } from "../components/member-form";
import { MemberHistory } from "../components/member-history";
import { memberStatus } from "../utils/member-state";

type PageData = {
  project: Project;
  templates: Array<Template>;
  catalog: AgentCatalog;
  limits: Limits;
};

export function NewMemberPage(data: PageData) {
  const { t } = useTranslation("team");
  const navigate = useNavigate();

  const add = useMutation({
    mutationFn: (input: MemberInput) => unwrap(createMember(data.project.id, input)),
    onSuccess() {
      void queryClient.invalidateQueries({ queryKey: queries.team(data.project.id).queryKey, refetchType: "none" });
      return navigate({ params: { projectId: data.project.id }, to: "/team/$projectId" });
    }
  });

  return (
    <>
      <h1 className="text-heading-h1">{t("newMember")}</h1>
      <MemberForm
        {...data}
        initial={{ enabled: true, isDefault: false, overrides: {}, scope: { kind: "project" }, templateId: null }}
        onSubmit={add.mutateAsync}
        submitLabel={t("addMember")}
      />
    </>
  );
}

function toInput({ templateId, overrides, scope, enabled, isDefault }: Member): MemberInput {
  return { enabled, isDefault, overrides, scope, templateId };
}

type MemberPageProps = PageData & {
  member: Member;
  runs: Array<RunSummary>;
};

export function MemberPage({ member, runs, ...data }: MemberPageProps) {
  const { t } = useTranslation(["team", "common"]);
  const navigate = useNavigate();
  /** A new revision remounts the form with what was saved. */
  const [form, setForm] = React.useState(() => ({ input: toInput(member), revision: 0 }));

  function adopt(saved: Member): void {
    setForm((current) => ({ input: toInput(saved), revision: current.revision + 1 }));
  }

  const save = useMutation({
    mutationFn: (input: MemberInput) => unwrap(updateMember(member.id, input)),
    onSuccess(saved) {
      adopt(saved);
      toast.success(t("common:savedChanges"));
      return queryClient.invalidateQueries({ queryKey: queries.team(data.project.id).queryKey });
    }
  });

  /** The member becomes the template, and from now on inherits from it. */
  const saveAsTemplate = useMutation({
    async mutationFn({ input, template }: { input: MemberInput; template: TemplateInput }) {
      const templates = await unwrap(createTemplate(template));
      const created = templates.find((item) => !data.templates.some((known) => known.id === item.id));
      if (!created) throw new Error(t("templateNotCreated"));
      return unwrap(updateMember(member.id, { ...input, overrides: {}, templateId: created.id }));
    },
    /** Also after a failure: the template may already exist when updating the member failed. */
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.templates().queryKey }),
        queryClient.invalidateQueries({ queryKey: queries.team(data.project.id).queryKey })
      ]),
    onSuccess(saved) {
      adopt(saved);
      toast.success(t("templateCreated"));
    }
  });

  const remove = useMutation({
    mutationFn: () => unwrap(removeMember(member.id)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      /** Only marked: asking again while this page is still up would not find the member. */
      void queryClient.invalidateQueries({ queryKey: queries.team(data.project.id).queryKey, refetchType: "none" });
      return navigate({ params: { projectId: data.project.id }, to: "/team/$projectId" });
    }
  });

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-heading-h1">{member.settings.name}</h1>
        <MemberState member={member} status={memberStatus(member, runs)} />
        <p className="text-mute">
          {t("worksWhen", { context: member.settings.role === MemberRole.SPECIALIST ? "schedule" : "task" })}
        </p>
      </div>

      <MemberHistory member={member} onRestored={adopt} />

      <MemberForm
        {...data}
        initial={form.input}
        key={form.revision}
        onSaveAsTemplate={(input, template) => saveAsTemplate.mutateAsync({ input, template })}
        onSubmit={save.mutateAsync}
        submitLabel={t("common:saveChanges")}
      />

      <ConfirmButton
        description={t("removeMemberHint")}
        label={t("removeMember")}
        onConfirm={() => remove.mutate()}
        title={t("removeMemberTitle", { name: member.settings.name })}
      />
    </>
  );
}
