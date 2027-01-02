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
import type { Project } from "@szumworks/shared/schemas/project";
import type { Member, Template } from "@szumworks/shared/schemas/team";
import { MemberRole } from "@szumworks/shared/types/team";
import { Link, useNavigate } from "@tanstack/react-router";
import i18next from "i18next";
import { CircleAlertIcon, PlusIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SelectField } from "~/components/ui/select-field";
import { useFactory, useSetService } from "~/features/factory";
import { useProjects } from "~/features/projects";
import { useRuns } from "~/features/runs";
import { useChecks } from "~/features/schedule";
import { ForemanCard } from "../components/foreman-card";
import { GuardCard } from "../components/guard-card";
import { MemberCard } from "../components/member-card";
import { useAddFromTemplates } from "../mutations/use-add-from-templates";
import { useProposeTeam } from "../mutations/use-propose-team";
import { useTeam } from "../queries/use-team";
import { useTemplates } from "../queries/use-templates";
import { coverageProblems } from "../utils/coverage";
import { memberStatus } from "../utils/member-state";
import { projectNames } from "../utils/project-names";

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
                  {template.usedIn.length > 0 ? t("usedIn", { projects: projectNames(template).join(", ") }) : ""}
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
  projectId: string;
  /** Shown when there is no such project. */
  fallback: React.ReactNode;
};

/** Without them a feature cannot be specified and planned. */
const CREW_ROLES = [MemberRole.ARCHITECT, MemberRole.RESEARCHER] as const;

export function TeamPage({ projectId, fallback }: TeamPageProps) {
  const { t } = useTranslation(["team", "common"]);
  const navigate = useNavigate();
  const projects = useProjects();
  const members = useTeam(projectId);
  const templates = useTemplates();
  const checks = useChecks().filter((check) => check.projectId === projectId);
  const factory = useFactory();
  const runs = useRuns();
  const propose = useProposeTeam(projectId, {
    onProposed(proposed) {
      if (proposed.length === 0) toast.info(t("noProposal"));
    }
  });
  const add = useAddFromTemplates(projectId);
  const serve = useSetService(projectId);
  const project = projects.find((item) => item.id === projectId);
  if (!project) return fallback;
  const problems = members.length > 0 ? coverageProblems(project.modules, members) : [];

  const hasCrew = CREW_ROLES.every((role) => members.some((member) => member.settings.role === role));

  const addMember = (
    <Button asChild variant={members.length === 0 ? "outline" : "default"}>
      <Link params={{ projectId: project.id }} to="/projects/$projectId/team/new">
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
            onValueChange={(projectId) => void navigate({ params: { projectId }, to: "/projects/$projectId/team" })}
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
              <Button disabled={add.isPending} onClick={() => add.mutate("triage")} variant="outline">
                {t("addTriage")}
              </Button>
            )}
            {hasCrew ? null : (
              <Button disabled={add.isPending} onClick={() => add.mutate("crew")} variant="outline">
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
