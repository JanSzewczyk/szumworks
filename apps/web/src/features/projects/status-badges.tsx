import { Badge } from "@szum-tech/design-system";
import { FolderState, type Project, ProjectStatus } from "@szumworks/shared";

const STATUS = {
  [ProjectStatus.UNCHECKED]: { label: "Niesprawdzony", variant: "outline" },
  [ProjectStatus.READY]: { label: "Gotowy", variant: "success" },
  [ProjectStatus.NEEDS_FIX]: { label: "Do poprawy", variant: "error" }
} as const;

type StatusBadgesProps = {
  project: Project;
};

export function StatusBadges({ project }: StatusBadgesProps) {
  const status = STATUS[project.status];

  return (
    <span className="flex flex-wrap gap-2">
      <Badge variant={status.variant}>{status.label}</Badge>
      {project.folderState === FolderState.MISSING ? <Badge variant="warning">Brak folderu</Badge> : null}
      {project.remoteUrl === null ? <Badge variant="outline">Bez origin</Badge> : null}
      {project.enabled ? null : <Badge variant="secondary">Wyłączony</Badge>}
    </span>
  );
}
