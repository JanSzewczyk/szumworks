import { Badge, Spinner } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import { FolderState, ProjectStatus } from "@szumworks/shared/types/project";
import { CircleCheckIcon, CircleDashedIcon, CircleXIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

const STATUSES = {
  [ProjectStatus.UNCHECKED]: { icon: CircleDashedIcon, variant: "secondary" },
  [ProjectStatus.READY]: { icon: CircleCheckIcon, variant: "success" },
  [ProjectStatus.NEEDS_FIX]: { icon: CircleXIcon, variant: "error" }
} as const;

type StatusBadgesProps = {
  project: Project;
  /** The gate runs now, so the last verdict is about to change. */
  checking?: boolean;
};

export function StatusBadges({ project, checking = false }: StatusBadgesProps) {
  const { t } = useTranslation("projects");
  const { icon: StatusIcon, variant } = STATUSES[project.status];

  return (
    <span className="flex flex-wrap gap-2">
      {checking ? (
        <Badge variant="primary">
          <Spinner aria-hidden="true" data-icon="inline-start" />
          {t("checking")}
        </Badge>
      ) : (
        <Badge variant={variant}>
          <StatusIcon data-icon="inline-start" />
          {t(`status.${project.status}`)}
        </Badge>
      )}
      {project.folderState === FolderState.MISSING ? (
        <Badge variant="warning">
          <TriangleAlertIcon data-icon="inline-start" />
          {t("noFolder")}
        </Badge>
      ) : null}
      {project.remoteUrl === null ? <Badge variant="outline">{t("noOrigin")}</Badge> : null}
      {project.enabled ? null : <Badge variant="secondary">{t("off")}</Badge>}
    </span>
  );
}
