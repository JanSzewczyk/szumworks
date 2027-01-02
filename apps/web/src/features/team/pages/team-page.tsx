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
  toast
} from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Member } from "@szumworks/shared/schemas/team";
import { MemberRole } from "@szumworks/shared/types/team";
import { Link } from "@tanstack/react-router";
import i18next from "i18next";
import { CircleAlertIcon, PlusIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useProjects } from "~/features/projects";
import { useRuns } from "~/features/runs";
import { MemberCard } from "../components/member-card";
import { useAddFromTemplates } from "../mutations/use-add-from-templates";
import { useProposeTeam } from "../mutations/use-propose-team";
import { useTeam } from "../queries/use-team";
import { coverageProblems } from "../utils/coverage";
import { memberStatus } from "../utils/member-state";

function scopeLabel(project: Project, member: Member): string {
  if (member.scope.kind === "project") return i18next.t("team:wholeProject");
  return member.scope.paths
    .map((path) => project.modules.find((module) => module.path === path)?.name ?? path)
    .join(", ");
}

type TeamPageProps = {
  projectId: string;
  /** Shown when there is no such project. */
  fallback: React.ReactNode;
};

/** Without them a feature cannot be specified and planned. */
const CREW_ROLES = [MemberRole.ARCHITECT, MemberRole.RESEARCHER] as const;

export function TeamPage({ projectId, fallback }: TeamPageProps) {
  const { t } = useTranslation("team");
  const projects = useProjects();
  const members = useTeam(projectId);
  const runs = useRuns();
  const propose = useProposeTeam(projectId, {
    onProposed(proposed) {
      if (proposed.length === 0) toast.info(t("noProposal"));
    }
  });
  const add = useAddFromTemplates(projectId);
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-heading-h1">{t("title")}</h1>
          <p className="text-mute wrap-anywhere">{project.name}</p>
        </div>
        <Button asChild variant="link">
          <Link to="/team/catalog">{t("catalogLink")}</Link>
        </Button>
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
    </>
  );
}
