import { Button, Card, CardContent, CardHeader, CardTitle, toast } from "@szum-tech/design-system";
import {
  type AgentCatalog,
  formatDateTime,
  type Limits,
  type Member,
  type MemberInput,
  MemberRole,
  type Project,
  type Template,
  type TemplateInput
} from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { createMember, createTemplate, removeMember, updateMember } from "~/api/team.ts";
import { ConfirmButton } from "~/components/confirm-button.tsx";
import { ui } from "~/i18n/index.ts";

import { MemberState } from "./member-card.tsx";
import { MemberForm } from "./member-form.tsx";

type BackLinkProps = {
  project: Project;
};

function BackLink({ project }: BackLinkProps) {
  return (
    <Button asChild className="self-start px-0" variant="link">
      <Link params={{ projectId: project.id }} to="/zespol/$projectId">
        {ui().team.of(project.name)}
      </Link>
    </Button>
  );
}

type PageData = {
  project: Project;
  templates: Array<Template>;
  catalog: AgentCatalog;
  limits: Limits;
};

export function NewMemberPage(data: PageData) {
  const navigate = useNavigate();
  const text = ui().team;

  const add = useMutation({
    mutationFn: (input: MemberInput) => unwrap(createMember(data.project.id, input)),
    onSuccess() {
      void queryClient.invalidateQueries({ queryKey: queries.team(data.project.id).queryKey, refetchType: "none" });
      return navigate({ params: { projectId: data.project.id }, to: "/zespol/$projectId" });
    }
  });

  return (
    <>
      <BackLink project={data.project} />
      <h1 className="text-heading-h1">{text.newMember}</h1>
      <MemberForm
        {...data}
        initial={{ enabled: true, isDefault: false, overrides: {}, scope: { kind: "project" }, templateId: null }}
        onSubmit={add.mutateAsync}
        submitLabel={text.addMember}
      />
    </>
  );
}

function toInput({ templateId, overrides, scope, enabled, isDefault }: Member): MemberInput {
  return { enabled, isDefault, overrides, scope, templateId };
}

export function MemberPage({ member, ...data }: PageData & { member: Member }) {
  const navigate = useNavigate();
  /** A new revision remounts the form with what was saved. */
  const [form, setForm] = React.useState(() => ({ input: toInput(member), revision: 0 }));
  const text = ui().team;

  function adopt(saved: Member): void {
    setForm((current) => ({ input: toInput(saved), revision: current.revision + 1 }));
  }

  const save = useMutation({
    mutationFn: (input: MemberInput) => unwrap(updateMember(member.id, input)),
    onSuccess(saved) {
      adopt(saved);
      toast.success(ui().common.savedChanges);
      return queryClient.invalidateQueries({ queryKey: queries.team(data.project.id).queryKey });
    }
  });

  /** The member becomes the template, and from now on inherits from it. */
  const saveAsTemplate = useMutation({
    async mutationFn({ input, template }: { input: MemberInput; template: TemplateInput }) {
      const templates = await unwrap(createTemplate(template));
      const created = templates.find((item) => !data.templates.some((known) => known.id === item.id));
      if (!created) throw new Error(text.templateNotCreated);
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
      toast.success(text.templateCreated);
    }
  });

  const remove = useMutation({
    mutationFn: () => unwrap(removeMember(member.id)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      /** Only marked: asking again while this page is still up would not find the member. */
      void queryClient.invalidateQueries({ queryKey: queries.team(data.project.id).queryKey, refetchType: "none" });
      return navigate({ params: { projectId: data.project.id }, to: "/zespol/$projectId" });
    }
  });

  return (
    <>
      <BackLink project={data.project} />
      <div className="flex flex-col gap-2">
        <h1 className="text-heading-h1">{member.settings.name}</h1>
        <MemberState member={member} />
        <p className="text-mute">{text.worksWhen(member.settings.role === MemberRole.SPECIALIST)}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{text.runs}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-mute">{text.noRuns}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{text.versions}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="max-h-32 overflow-auto">
              {member.versions.map((item) => (
                <li key={item.version}>
                  {text.version(item.version)}{" "}
                  <span className="text-mute">{formatDateTime(item.createdAt, "medium")}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <MemberForm
        {...data}
        initial={form.input}
        key={form.revision}
        onSaveAsTemplate={(input, template) => saveAsTemplate.mutateAsync({ input, template })}
        onSubmit={save.mutateAsync}
        submitLabel={ui().common.saveChanges}
      />

      <ConfirmButton
        description={text.removeMemberHint}
        label={text.removeMember}
        onConfirm={() => remove.mutate()}
        title={text.removeMemberTitle(member.settings.name)}
      />
    </>
  );
}
