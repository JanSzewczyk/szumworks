import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import { Link } from "@tanstack/react-router";
import { FolderGit2Icon, PlusIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { StatusBadges } from "../components/status-badges";

function AddProjectButton() {
  const { t } = useTranslation("common");
  return (
    <Button asChild>
      <Link to="/projects/new">
        <PlusIcon />
        {t("addProject")}
      </Link>
    </Button>
  );
}

type ProjectsPageProps = {
  projects: Array<Project>;
};

export function ProjectsPage({ projects }: ProjectsPageProps) {
  const { t } = useTranslation(["projects", "common"]);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-heading-h1">{t("common:projects")}</h1>
        {projects.length > 0 ? <AddProjectButton /> : null}
      </div>
      {projects.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderGit2Icon />
            </EmptyMedia>
            <EmptyTitle>{t("common:noProjects")}</EmptyTitle>
            <EmptyDescription>{t("emptyHint")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <AddProjectButton />
          </EmptyContent>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("common:project")}</TableHead>
              <TableHead>{t("common:modules")}</TableHead>
              <TableHead>{t("state")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.map((project) => (
              <TableRow key={project.id}>
                <TableCell>
                  <Button asChild className="px-0" variant="link">
                    <Link params={{ projectId: project.id }} to="/projects/$projectId">
                      {project.name}
                    </Link>
                  </Button>
                  <div className="text-mute break-all">{project.path}</div>
                </TableCell>
                <TableCell>
                  {project.modules.map((module) => (
                    <div key={module.path}>
                      {module.name} <span className="text-mute">{module.technology}</span>
                    </div>
                  ))}
                </TableCell>
                <TableCell>
                  <StatusBadges project={project} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
