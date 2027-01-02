import { toast } from "@szum-tech/design-system";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Limits, Member, MemberInput, Template } from "@szumworks/shared/schemas/team";
import { MemberRole } from "@szumworks/shared/types/team";
import { useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { ConfirmButton } from "~/components/ui/confirm-button";
import { useRuns } from "~/features/runs";
import { MemberState } from "../components/member-card";
import { MemberForm } from "../components/member-form";
import { MemberHistory } from "../components/member-history";
import { useAddMember } from "../mutations/use-add-member";
import { useRemoveMember } from "../mutations/use-remove-member";
import { useSaveMemberAsTemplate } from "../mutations/use-save-member-as-template";
import { useUpdateMember } from "../mutations/use-update-member";
import { useMemberData } from "../queries/use-member-data";
import { useTeam } from "../queries/use-team";
import { memberStatus } from "../utils/member-state";

type PageData = {
  project: Project;
  templates: Array<Template>;
  catalog: AgentCatalog;
  limits: Limits;
};

export function NewMemberPage({ projectId }: { projectId: string }) {
  const { t } = useTranslation("team");
  const navigate = useNavigate();
  const data = useMemberData(projectId);
  const add = useAddMember(projectId, {
    onAdded: () => navigate({ params: { projectId }, to: "/projects/$projectId/team" })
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

function MemberEditor({ member, ...data }: PageData & { member: Member }) {
  const { t } = useTranslation(["team", "common"]);
  const navigate = useNavigate();
  const runs = useRuns();
  /** A new revision remounts the form with what was saved. */
  const [form, setForm] = React.useState(() => ({ input: toInput(member), revision: 0 }));

  function adopt(saved: Member): void {
    setForm((current) => ({ input: toInput(saved), revision: current.revision + 1 }));
  }

  const save = useUpdateMember({
    memberId: member.id,
    onSaved(saved) {
      adopt(saved);
      toast.success(t("common:savedChanges"));
    },
    projectId: data.project.id
  });

  const saveAsTemplate = useSaveMemberAsTemplate({
    memberId: member.id,
    onSaved(saved) {
      adopt(saved);
      toast.success(t("templateCreated"));
    },
    projectId: data.project.id,
    templates: data.templates
  });

  const remove = useRemoveMember({
    memberId: member.id,
    onRemoved: () => navigate({ params: { projectId: data.project.id }, to: "/projects/$projectId/team" }),
    projectId: data.project.id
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

type MemberPageProps = {
  projectId: string;
  memberId: string;
  /** Shown when there is no such member. */
  fallback: React.ReactNode;
};

export function MemberPage({ projectId, memberId, fallback }: MemberPageProps) {
  const data = useMemberData(projectId);
  const member = useTeam(projectId).find((item) => item.id === memberId);
  if (!member) return fallback;
  return <MemberEditor key={member.id} member={member} {...data} />;
}
