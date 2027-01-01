import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
  toast
} from "@szum-tech/design-system";
import type { Check, Member, Project, Template } from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { CircleAlertIcon, PlusIcon } from "lucide-react";
import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { proposeTeam } from "~/api/team.ts";
import { SelectField } from "~/components/select-field.tsx";
import { ui } from "~/i18n/index.ts";

import { coverageProblems } from "./coverage.ts";
import { GuardCard } from "./guard-card.tsx";
import { MemberCard } from "./member-card.tsx";

function scopeLabel(project: Project, member: Member): string {
  if (member.scope.kind === "project") return ui().team.wholeProject;
  return member.scope.paths
    .map((path) => project.modules.find((module) => module.path === path)?.name ?? path)
    .join(", ");
}

type TemplatesProps = {
  templates: Array<Template>;
};

function Templates({ templates }: TemplatesProps) {
  const text = ui().team;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-heading-h2">{text.templates}</h2>
        <Button asChild variant="outline">
          <Link params={{ templateId: "nowy" }} to="/zespol/wzorce/$templateId">
            {text.addTemplate}
          </Link>
        </Button>
      </div>
      {templates.length === 0 ? (
        <p className="text-mute">{text.templatesHint}</p>
      ) : (
        <ItemGroup className="gap-2">
          {templates.map((template) => (
            <Item key={template.id} variant="outline">
              <ItemContent>
                <ItemTitle>{template.settings.name}</ItemTitle>
                <ItemDescription>
                  {text.roles[template.settings.role]}
                  {template.usedIn.length > 0 ? text.usedIn([...new Set(template.usedIn)].join(", ")) : ""}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button asChild size="sm" variant="ghost">
                  <Link params={{ templateId: template.id }} to="/zespol/wzorce/$templateId">
                    {text.edit}
                  </Link>
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
    </section>
  );
}

type TeamPageProps = {
  projects: Array<Project>;
  project: Project;
  members: Array<Member>;
  templates: Array<Template>;
  /** Checks of this project. */
  checks: Array<Check>;
};

export function TeamPage({ projects, project, members, templates, checks }: TeamPageProps) {
  const navigate = useNavigate();
  const problems = members.length > 0 ? coverageProblems(project.modules, members) : [];
  const text = ui().team;

  const propose = useMutation({
    mutationFn: () => unwrap(proposeTeam(project.id)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.team(project.id).queryKey }),
        queryClient.invalidateQueries({ queryKey: queries.templates().queryKey })
      ]),
    onSuccess(proposed) {
      if (proposed.length === 0) toast.info(text.noProposal);
    }
  });

  const addMember = (
    <Button asChild variant={members.length === 0 ? "outline" : "default"}>
      <Link params={{ projectId: project.id }} to="/zespol/$projectId/nowy">
        <PlusIcon />
        {text.addMember}
      </Link>
    </Button>
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-heading-h1">{text.title}</h1>
        <Button asChild className="mr-auto" variant="link">
          <Link to="/zespol/katalog">{text.catalogLink}</Link>
        </Button>
        <div className="w-64">
          <SelectField
            label={ui().common.project}
            onValueChange={(projectId) => void navigate({ params: { projectId }, to: "/zespol/$projectId" })}
            options={projects.map((item) => ({ label: item.name, value: item.id }))}
            value={project.id}
          />
        </div>
      </div>

      {problems.length > 0 ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{text.incomplete}</AlertTitle>
          <AlertDescription>
            <ul>
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      {members.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{text.none}</EmptyTitle>
            <EmptyDescription>{text.noneHint}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center">
            <Button loading={propose.isPending} onClick={() => propose.mutate()}>
              {text.propose}
            </Button>
            {addMember}
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {members.map((member) => (
              <MemberCard key={member.id} member={member} scope={scopeLabel(project, member)} />
            ))}
          </div>
          <div>{addMember}</div>
        </>
      )}

      <GuardCard checks={checks} projectId={project.id} />

      <Templates templates={templates} />
    </>
  );
}
