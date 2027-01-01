import { Button, Card, CardContent, CardHeader, CardTitle, toast } from "@szum-tech/design-system";
import {
  type AgentCatalog,
  type Limits,
  type Member,
  type MemberInput,
  MemberRole,
  type Project,
  type Template,
  type TemplateInput
} from "@szumworks/shared";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import * as React from "react";

import { createMember, createTemplate, removeMember, updateMember } from "~/api/team.ts";
import { ConfirmButton } from "~/components/confirm-button.tsx";

import { MemberState } from "./member-card.tsx";
import { MemberForm } from "./member-form.tsx";

const dateTime = new Intl.DateTimeFormat("pl-PL", { dateStyle: "medium", timeStyle: "short" });

type BackLinkProps = {
  project: Project;
};

function BackLink({ project }: BackLinkProps) {
  return (
    <Button asChild className="self-start px-0" variant="link">
      <Link params={{ projectId: project.id }} to="/zespol/$projectId">
        Zespół {project.name}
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

  async function add(input: MemberInput): Promise<string | null> {
    const [error] = await createMember(data.project.id, input);
    if (error) return error.message;
    await navigate({ params: { projectId: data.project.id }, to: "/zespol/$projectId" });
    return null;
  }

  return (
    <>
      <BackLink project={data.project} />
      <h1 className="text-heading-h1">Nowy członek zespołu</h1>
      <MemberForm
        {...data}
        initial={{ enabled: true, isDefault: false, overrides: {}, scope: { kind: "project" }, templateId: null }}
        onSubmit={add}
        submitLabel="Dodaj członka"
      />
    </>
  );
}

function toInput({ templateId, overrides, scope, enabled, isDefault }: Member): MemberInput {
  return { enabled, isDefault, overrides, scope, templateId };
}

export function MemberPage({ member, ...data }: PageData & { member: Member }) {
  const router = useRouter();
  const navigate = useNavigate();
  /** A new revision remounts the form with what was saved. */
  const [form, setForm] = React.useState(() => ({ input: toInput(member), revision: 0 }));

  function adopt(saved: Member): void {
    setForm((current) => ({ input: toInput(saved), revision: current.revision + 1 }));
  }

  async function save(input: MemberInput): Promise<string | null> {
    const [error, saved] = await updateMember(member.id, input);
    if (error) return error.message;
    adopt(saved);
    toast.success("Zapisano zmiany");
    await router.invalidate();
    return null;
  }

  /** The member becomes the template, and from now on inherits from it. */
  async function saveAsTemplate(input: MemberInput, template: TemplateInput): Promise<string | null> {
    const [templateError, templates] = await createTemplate(template);
    if (templateError) return templateError.message;
    const created = templates.find((item) => !data.templates.some((known) => known.id === item.id));
    if (!created) return "Nie utworzono wzorca";
    const [error, saved] = await updateMember(member.id, { ...input, overrides: {}, templateId: created.id });
    if (!error) {
      adopt(saved);
      toast.success("Utworzono wzorzec");
    }
    await router.invalidate();
    return error ? error.message : null;
  }

  async function remove(): Promise<void> {
    const [error] = await removeMember(member.id);
    if (error) toast.error(error.message);
    else await navigate({ params: { projectId: data.project.id }, to: "/zespol/$projectId" });
  }

  return (
    <>
      <BackLink project={data.project} />
      <div className="flex flex-col gap-2">
        <h1 className="text-heading-h1">{member.settings.name}</h1>
        <MemberState member={member} />
        <p className="text-mute">
          Kiedy pracuje:{" "}
          {member.settings.role === MemberRole.SPECIALIST ? "według harmonogramu" : "w przebiegu zadania"}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Przebiegi i koszt</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-mute">Brak. Członkowie zaczną pracować w etapie 3.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Wersje</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="max-h-32 overflow-auto">
              {member.versions.map((item) => (
                <li key={item.version}>
                  Wersja {item.version} <span className="text-mute">{dateTime.format(new Date(item.createdAt))}</span>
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
        onSaveAsTemplate={saveAsTemplate}
        onSubmit={save}
        submitLabel="Zapisz zmiany"
      />

      <ConfirmButton
        description="Znikną jego ustawienia i historia wersji."
        label="Usuń członka"
        onConfirm={() => void remove()}
        title={`Usunąć ${member.settings.name} z zespołu?`}
      />
    </>
  );
}
