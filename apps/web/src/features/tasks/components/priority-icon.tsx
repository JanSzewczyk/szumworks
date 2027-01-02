import { Tooltip, TooltipContent, TooltipTrigger } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { TaskPriority } from "@szumworks/shared/types/task";
import { ChevronDownIcon, ChevronsUpIcon, EqualIcon, type LucideIcon, RepeatIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

const LOOKS: Record<TaskPriority | "routine", { Icon: LucideIcon; color: string }> = {
  [TaskPriority.HIGH]: { color: "text-error", Icon: ChevronsUpIcon },
  [TaskPriority.LOW]: { color: "text-muted-foreground", Icon: ChevronDownIcon },
  [TaskPriority.MEDIUM]: { color: "text-warning-text", Icon: EqualIcon },
  routine: { color: "text-muted-foreground", Icon: RepeatIcon }
};

type PriorityIconProps = {
  /** `null` for recurring work, which has no priority. */
  priority: TaskPriority | null;
  /** Off in a long table: one stop of the Tab key less in every row. Its name is read all the same. */
  isFocusable?: boolean;
};

/** A shape and a color for each priority; the name shows on hover and focus only. */
export function PriorityIcon({ priority, isFocusable = true }: PriorityIconProps) {
  const { t } = useTranslation("tasks");
  const look = priority ?? "routine";
  const { Icon, color } = LOOKS[look];
  const name = t(`priorityNames.${look}`);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          aria-label={name}
          className={cn("inline-flex shrink-0", color)}
          role="img"
          tabIndex={isFocusable ? 0 : undefined}
        >
          <Icon aria-hidden="true" className="size-5" />
        </span>
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  );
}
