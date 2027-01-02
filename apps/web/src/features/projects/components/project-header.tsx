import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import { FolderState } from "@szumworks/shared/types/project";
import {
  EllipsisVerticalIcon,
  FolderGit2Icon,
  FolderIcon,
  PowerIcon,
  PowerOffIcon,
  RefreshCwIcon,
  Trash2Icon
} from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { repositoryLink } from "../utils/repository-link";
import { StatusBadges } from "./status-badges";

type ProjectHeaderProps = {
  project: Project;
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
  checking,
  switching,
  menuRef,
  onRescan,
  onSwitch,
  onRemove
}: ProjectHeaderProps) {
  const { t } = useTranslation("projects");
  const repository = project.remoteUrl === null ? null : repositoryLink(project.remoteUrl);
  const technologies = [...new Set(project.modules.map((module) => module.technology).filter(Boolean))].join(", ");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-heading-h1">{project.name}</h1>
          <StatusBadges checking={checking} project={project} />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button aria-label={t("menu.label")} ref={menuRef} size="icon" variant="outline">
              <EllipsisVerticalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem disabled={project.folderState === FolderState.MISSING} onSelect={onRescan}>
              <RefreshCwIcon />
              {t("page.rescan")}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={switching} onSelect={() => onSwitch(!project.enabled)}>
              {project.enabled ? <PowerOffIcon /> : <PowerIcon />}
              {project.enabled ? t("menu.switchOff") : t("menu.switchOn")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onRemove} variant="error">
              <Trash2Icon />
              {t("page.remove")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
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
        <span className="flex min-w-0 items-center gap-2">
          <FolderIcon aria-hidden="true" className="size-4 shrink-0" />
          <code className="text-code break-all">{project.path}</code>
        </span>
        {technologies ? <span>{technologies}</span> : null}
      </div>
    </div>
  );
}
