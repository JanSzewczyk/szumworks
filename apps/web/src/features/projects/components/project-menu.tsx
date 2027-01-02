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
import { EllipsisVerticalIcon, PowerIcon, PowerOffIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

type ProjectMenuProps = {
  project: Project;
  /** The name of the button. */
  label: string;
  variant: "ghost" | "outline";
  switching: boolean;
  /** The menu's button, where focus goes back after a dialog opened from the menu. */
  menuRef?: React.Ref<HTMLButtonElement>;
  /** Left out where there is nowhere to show the differences a scan finds. */
  onRescan?(): void;
  onSwitch(enabled: boolean): void;
  onRemove(): void;
};

export function ProjectMenu({
  project,
  label,
  variant,
  switching,
  menuRef,
  onRescan,
  onSwitch,
  onRemove
}: ProjectMenuProps) {
  const { t } = useTranslation("projects");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button aria-label={label} ref={menuRef} size="icon" variant={variant}>
          <EllipsisVerticalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {onRescan ? (
          <DropdownMenuItem disabled={project.folderState === FolderState.MISSING} onSelect={onRescan}>
            <RefreshCwIcon />
            {t("page.rescan")}
          </DropdownMenuItem>
        ) : null}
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
  );
}
