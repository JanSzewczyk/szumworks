import { Badge } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import { FolderState, ProjectStatus } from "@szumworks/shared/types/project";
import { useTranslation } from "react-i18next";

const STATUS_VARIANTS = {
  [ProjectStatus.UNCHECKED]: "outline",
  [ProjectStatus.READY]: "success",
  [ProjectStatus.NEEDS_FIX]: "error"
} as const;

type StatusBadgesProps = {
  project: Project;
};

export function StatusBadges({ project }: StatusBadgesProps) {
  const { t } = useTranslation("projects");

  return (
    <span className="flex flex-wrap gap-2">
      <Badge variant={STATUS_VARIANTS[project.status]}>{t(`status.${project.status}`)}</Badge>
      {project.folderState === FolderState.MISSING ? <Badge variant="warning">{t("noFolder")}</Badge> : null}
      {project.remoteUrl === null ? <Badge variant="outline">{t("noOrigin")}</Badge> : null}
      {project.enabled ? null : <Badge variant="secondary">{t("off")}</Badge>}
    </span>
  );
}
