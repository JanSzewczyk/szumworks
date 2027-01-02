import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@szum-tech/design-system";
import { EllipsisVerticalIcon, Trash2Icon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

type AgentMenuProps = {
  /** The menu's button, where focus goes back after a dialog opened from the menu. */
  menuRef: React.Ref<HTMLButtonElement>;
  onRemove(): void;
};

/** What is done with an agent less often than editing it. */
export function AgentMenu({ menuRef, onRemove }: AgentMenuProps) {
  const { t } = useTranslation("team");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button aria-label={t("moreActions")} ref={menuRef} size="icon" variant="outline">
          <EllipsisVerticalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={onRemove} variant="error">
          <Trash2Icon />
          {t("removeAgent.label")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
