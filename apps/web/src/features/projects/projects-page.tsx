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
import type { Project } from "@szumworks/shared";
import { Link } from "@tanstack/react-router";
import { FolderGit2Icon, PlusIcon } from "lucide-react";

import { ui } from "~/i18n/index.ts";

import { StatusBadges } from "./status-badges.tsx";

function AddProjectButton() {
  return (
    <Button asChild>
      <Link to="/projekty/nowy">
        <PlusIcon />
        {ui().common.addProject}
      </Link>
    </Button>
  );
}

type ProjectsPageProps = {
  projects: Array<Project>;
};

export function ProjectsPage({ projects }: ProjectsPageProps) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-heading-h1">{ui().common.projects}</h1>
        {projects.length > 0 ? <AddProjectButton /> : null}
      </div>
      {projects.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderGit2Icon />
            </EmptyMedia>
            <EmptyTitle>{ui().common.noProjects}</EmptyTitle>
            <EmptyDescription>{ui().projects.emptyHint}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <AddProjectButton />
          </EmptyContent>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{ui().common.project}</TableHead>
              <TableHead>{ui().common.modules}</TableHead>
              <TableHead>{ui().projects.state}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.map((project) => (
              <TableRow key={project.id}>
                <TableCell>
                  <Button asChild className="px-0" variant="link">
                    <Link params={{ projectId: project.id }} to="/projekty/$projectId">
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
