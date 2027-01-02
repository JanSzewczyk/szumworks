import { Button, SortableItemHandle } from "@szum-tech/design-system";
import { GripVerticalIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

type WorkHandleProps = {
  title: string;
  projectName: string;
};

/** Moves its row, by the mouse, by touch after a short hold, and with the keyboard. */
export function WorkHandle({ title, projectName }: WorkHandleProps) {
  const { t } = useTranslation("work");

  return (
    /* Above the link of the row. */
    <SortableItemHandle asChild className="relative z-10 touch-manipulation align-middle">
      <Button
        aria-label={t("move", { project: projectName, work: title })}
        /* The library says it in English only. */
        aria-roledescription={t("moving.role")}
        className="text-muted-foreground"
        size="icon-sm"
        variant="ghost"
      >
        <GripVerticalIcon />
      </Button>
    </SortableItemHandle>
  );
}
