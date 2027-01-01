import { Badge } from "@szum-tech/design-system";
import { FolderState, type Project, ProjectStatus } from "@szumworks/shared";

import { ui } from "~/i18n/index.ts";

const STATUS_VARIANTS = {
  [ProjectStatus.UNCHECKED]: "outline",
  [ProjectStatus.READY]: "success",
  [ProjectStatus.NEEDS_FIX]: "error"
} as const;

type StatusBadgesProps = {
  project: Project;
};

export function StatusBadges({ project }: StatusBadgesProps) {
  const text = ui().projects;

  return (
    <span className="flex flex-wrap gap-2">
      <Badge variant={STATUS_VARIANTS[project.status]}>{text.status[project.status]}</Badge>
      {project.folderState === FolderState.MISSING ? <Badge variant="warning">{text.noFolder}</Badge> : null}
      {project.remoteUrl === null ? <Badge variant="outline">{text.noOrigin}</Badge> : null}
      {project.enabled ? null : <Badge variant="secondary">{text.off}</Badge>}
    </span>
  );
}
