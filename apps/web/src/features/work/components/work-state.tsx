import { Badge, Spinner, Tooltip, TooltipContent, TooltipTrigger } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import { CalendarClockIcon, CircleXIcon, ClockIcon, HandIcon, PauseIcon, PowerOffIcon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { stateText, type WorkStateValue } from "../utils/state-text";

type Look = {
  Icon: React.ComponentType<{ className?: string }>;
  variant: React.ComponentProps<typeof Badge>["variant"];
  /** Of the icon alone. */
  color: string;
};

const WAITS_FOR_USER: Look = { color: "text-warning-text", Icon: HandIcon, variant: "warning" };

function lookOf(state: WorkStateValue): Look {
  switch (state.phase) {
    case "working":
      if (state.waitsFor === "user") return WAITS_FOR_USER;
      return state.waitsFor === "limit"
        ? { color: "text-muted-foreground", Icon: PauseIcon, variant: "secondary" }
        : { color: "text-primary-text", Icon: Spinner, variant: "primary" };
    case "queued":
      return { color: "text-muted-foreground", Icon: state.isOff ? PowerOffIcon : ClockIcon, variant: "secondary" };
    case "held":
      return state.waitsForUser ? WAITS_FOR_USER : { ...WAITS_FOR_USER, Icon: PauseIcon };
    case "problem":
      return { color: "text-error", Icon: CircleXIcon, variant: "error" };
    default:
      return { color: "text-muted-foreground", Icon: CalendarClockIcon, variant: "outline" };
  }
}

type WorkStateProps = {
  state: WorkStateValue;
};

/** Why the work waits shows on hover and focus. */
export function WorkState({ state }: WorkStateProps) {
  const { t } = useTranslation("work");
  const { Icon, variant } = lookOf(state);
  const why = state.phase === "queued" ? state.why : undefined;
  const badge = (
    /* Long reasons wrap instead of pushing the table wider. One with a tooltip lies above the link of the row. */
    <Badge
      className={cn("h-auto max-w-full text-left whitespace-normal", why ? "relative z-10" : "")}
      variant={variant}
      {...(why ? { tabIndex: 0 } : {})}
    >
      <Icon aria-hidden="true" className="shrink-0" data-icon="inline-start" />
      {stateText(state, t)}
    </Badge>
  );

  if (!why) return badge;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{badge}</TooltipTrigger>
      <TooltipContent>{why}</TooltipContent>
    </Tooltip>
  );
}

/** The state where there is no room for its words, which then stand under the name, with the reason. */
export function WorkStateIcon({ state }: WorkStateProps) {
  const { t } = useTranslation("work");
  const { Icon, color } = lookOf(state);

  return (
    <span aria-label={stateText(state, t)} className={cn("inline-flex", color)} role="img">
      <Icon aria-hidden="true" className="size-4" />
    </span>
  );
}
