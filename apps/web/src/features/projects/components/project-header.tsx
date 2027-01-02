import { Button } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import { Link } from "@tanstack/react-router";
import { FolderGit2Icon, FolderIcon, GlobeIcon, PlusIcon, UsersIcon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { repositoryLink } from "../utils/repository-link";
import { ProjectMenu } from "./project-menu";
import { StatusBadges } from "./status-badges";

type ProjectHeaderProps = {
  project: Project;
  /** The address GitHub names for the project. */
  homepage?: string | null;
  checking: boolean;
  switching: boolean;
  /** The menu's button, where focus goes back after a dialog opened from the menu. */
  menuRef?: React.Ref<HTMLButtonElement>;
  onRescan(): void;
  onSwitch(enabled: boolean): void;
  onRemove(): void;
};

export function ProjectHeader({
  project,
  homepage = null,
  checking,
  switching,
  menuRef,
  onRescan,
  onSwitch,
  onRemove
}: ProjectHeaderProps) {
  const { t } = useTranslation(["projects", "nav", "tasks"]);
  const repository = project.remoteUrl === null ? null : repositoryLink(project.remoteUrl);
  const technologies = [...new Set(project.modules.map((module) => module.technology).filter(Boolean))].join(", ");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-heading-h1">{project.name}</h1>
          <StatusBadges checking={checking} project={project} />
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <Link params={{ projectId: project.id }} to="/projects/$projectId/team">
              <UsersIcon />
              {t("nav:team")}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link search={{ projectId: project.id, task: "new" }} to="/tasks">
              <PlusIcon />
              {t("tasks:add")}
            </Link>
          </Button>
          <ProjectMenu
            label={t("menu.label")}
            menuRef={menuRef}
            onRemove={onRemove}
            onRescan={onRescan}
            onSwitch={onSwitch}
            project={project}
            switching={switching}
            variant="outline"
          />
        </div>
      </div>
      <div className="text-mute flex flex-wrap items-center gap-x-5 gap-y-1">
        {repository ? (
          <span className="flex min-w-0 items-center gap-2">
            <FolderGit2Icon aria-hidden="true" className="size-4 shrink-0" />
            {repository.href ? (
              <a className="hover:text-foreground break-all" href={repository.href} rel="noreferrer" target="_blank">
                {repository.label}
              </a>
            ) : (
              <span className="break-all">{repository.label}</span>
            )}
          </span>
        ) : null}
        {homepage ? (
          <span className="flex min-w-0 items-center gap-2">
            <GlobeIcon aria-hidden="true" className="size-4 shrink-0" />
            <a className="hover:text-foreground break-all" href={homepage} rel="noreferrer" target="_blank">
              {homepage.replace(/^https?:\/\//, "").replace(/\/$/, "")}
            </a>
          </span>
        ) : null}
        <span className="flex min-w-0 items-center gap-2">
          <FolderIcon aria-hidden="true" className="size-4 shrink-0" />
          <code className="text-code break-all">{project.pathLabel}</code>
        </span>
        {technologies ? <span>{technologies}</span> : null}
      </div>
    </div>
  );
}
