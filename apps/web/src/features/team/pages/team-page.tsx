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
import type { Result } from "@szumworks/shared/lib/service-error";
import type { Check } from "@szumworks/shared/schemas/check";
import type { FactoryState, Service } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Member, Template } from "@szumworks/shared/schemas/team";
import { MemberRole } from "@szumworks/shared/types/team";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import i18next from "i18next";
import { CircleAlertIcon, PlusIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { SelectField } from "~/components/ui/select-field";
import { setService } from "~/features/factory/api/factory";
import { addCrew, addTriage, proposeTeam } from "../api/team";
import { ForemanCard } from "../components/foreman-card";
import { GuardCard } from "../components/guard-card";
import { MemberCard } from "../components/member-card";
import { coverageProblems } from "../utils/coverage";
import { memberStatus } from "../utils/member-state";

function scopeLabel(project: Project, member: Member): string {
  if (member.scope.kind === "project") return i18next.t("team:wholeProject");
  return member.scope.paths
    .map((path) => project.modules.find((module) => module.path === path)?.name ?? path)
    .join(", ");
}

type TemplatesProps = {
  templates: Array<Template>;
};

function Templates({ templates }: TemplatesProps) {
  const { t } = useTranslation("team");

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-heading-h2">{t("templates")}</h2>
        <Button asChild variant="outline">
          <Link params={{ templateId: "new" }} to="/team/templates/$templateId">
            {t("addTemplate")}
          </Link>
        </Button>
      </div>
      {templates.length === 0 ? (
        <p className="text-mute">{t("templatesHint")}</p>
      ) : (
        <ItemGroup className="gap-2">
          {templates.map((template) => (
            <Item key={template.id} variant="outline">
              <ItemContent>
                <ItemTitle>{template.settings.name}</ItemTitle>
                <ItemDescription>
                  {t(`roles.${template.settings.role}`)}
                  {template.usedIn.length > 0
                    ? t("usedIn", { projects: [...new Set(template.usedIn)].join(", ") })
                    : ""}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Button asChild size="sm" variant="ghost">
                  <Link params={{ templateId: template.id }} to="/team/templates/$templateId">
                    {t("edit")}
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
  factory: FactoryState;
  runs: Array<RunSummary>;
};

/** Without them a feature cannot be specified and planned. */
const CREW_ROLES = [MemberRole.ARCHITECT, MemberRole.RESEARCHER] as const;

export function TeamPage({ projects, project, members, templates, checks, factory, runs }: TeamPageProps) {
  const { t } = useTranslation(["team", "common"]);
  const navigate = useNavigate();
  const problems = members.length > 0 ? coverageProblems(project.modules, members) : [];

  const propose = useMutation({
    mutationFn: () => unwrap(proposeTeam(project.id)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.team(project.id).queryKey }),
        queryClient.invalidateQueries({ queryKey: queries.templates().queryKey })
      ]),
    onSuccess(proposed) {
      if (proposed.length === 0) toast.info(t("noProposal"));
    }
  });

  const hasCrew = CREW_ROLES.every((role) => members.some((member) => member.settings.role === role));

  /** Adds members from their templates. */
  const add = useMutation({
    mutationFn: (request: () => Promise<Result<unknown>>) => unwrap(request()),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.team(project.id).queryKey }),
        queryClient.invalidateQueries({ queryKey: queries.templates().queryKey })
      ])
  });

  const serve = useMutation({
    mutationFn: (service: Service) => unwrap(setService(project.id, service)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.projects().queryKey }),
        queryClient.invalidateQueries({ queryKey: queries.factory().queryKey })
      ])
  });

  const addMember = (
    <Button asChild variant={members.length === 0 ? "outline" : "default"}>
      <Link params={{ projectId: project.id }} to="/team/$projectId/new">
        <PlusIcon />
        {t("addMember")}
      </Link>
    </Button>
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-heading-h1">{t("title")}</h1>
        <Button asChild className="mr-auto" variant="link">
          <Link to="/team/catalog">{t("catalogLink")}</Link>
        </Button>
        <div className="w-64">
          <SelectField
            label={t("common:project")}
            onValueChange={(projectId) => void navigate({ params: { projectId }, to: "/team/$projectId" })}
            options={projects.map((item) => ({ label: item.name, value: item.id }))}
            value={project.id}
          />
        </div>
      </div>

      {problems.length > 0 ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("incomplete")}</AlertTitle>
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
            <EmptyTitle>{t("none")}</EmptyTitle>
            <EmptyDescription>{t("noneHint")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center">
            <Button loading={propose.isPending} onClick={() => propose.mutate()}>
              {t("propose")}
            </Button>
            {addMember}
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {members.map((member) => (
              <MemberCard
                key={member.id}
                member={member}
                scope={scopeLabel(project, member)}
                status={memberStatus(member, runs)}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {addMember}
            {members.some((member) => member.settings.role === MemberRole.SPECIALIST) ? null : (
              <Button
                disabled={add.isPending}
                onClick={() => add.mutate(() => addTriage(project.id))}
                variant="outline"
              >
                {t("addTriage")}
              </Button>
            )}
            {hasCrew ? null : (
              <Button disabled={add.isPending} onClick={() => add.mutate(() => addCrew(project.id))} variant="outline">
                {t("addCrew")}
              </Button>
            )}
          </div>
        </>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <ForemanCard
          factory={factory}
          onChange={(service) => serve.mutate(service)}
          pending={serve.isPending}
          project={project}
        />
        <GuardCard checks={checks} projectId={project.id} />
      </div>

      <Templates templates={templates} />
    </>
  );
}
