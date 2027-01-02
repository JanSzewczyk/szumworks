import { Badge, Spinner, Tooltip, TooltipContent, TooltipTrigger } from "@szum-tech/design-system";
import { cn } from "@szum-tech/design-system/utils";
import type { TFunction } from "i18next";
import { CalendarClockIcon, CircleXIcon, ClockIcon, HandIcon, PauseIcon, PowerOffIcon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

/** Where a piece of work of the foreman or the guard stands. */
export type WorkStateValue =
  /** `text` is the current step, or what the run waits for while it keeps its place. */
  | { phase: "working"; text: string; waitsFor?: "limit" | "user" }
  /** It starts by itself; `why` says what it waits for. With `isOff` only once the factory is on. */
  | { phase: "queued"; why?: string; isOff?: boolean }
  /** It will not start without a change, for which `text` gives the reason. */
  | { phase: "held"; text: string; waitsForUser: boolean; detail?: string }
  /** What a check found. */
  | { phase: "problem"; text: string }
  /** `text` is the time. */
  | { phase: "planned"; text: string };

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

export function stateText(state: WorkStateValue, t: TFunction<"work">): string {
  if (state.phase !== "queued") return state.text;
  return state.isOff ? t("factoryOff") : t("queued");
}

type WhyProps = {
  state: WorkStateValue;
  /** Takes the focus, so the keyboard shows the reason too. */
  children: React.ReactElement;
};

/** Why the work waits, on hover and focus. Nothing to say: only what is inside. */
function Why({ state, children }: WhyProps) {
  if (state.phase !== "queued" || !state.why) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{state.why}</TooltipContent>
    </Tooltip>
  );
}

/** Above the link of the row, and on the way of the Tab key only when it has something to show. */
function reach(state: WorkStateValue) {
  return state.phase === "queued" && state.why ? { className: "relative z-10", tabIndex: 0 } : { className: "" };
}

type WorkStateProps = {
  state: WorkStateValue;
};

export function WorkState({ state }: WorkStateProps) {
  const { t } = useTranslation("work");
  const { Icon, variant } = lookOf(state);
  const { className, ...focus } = reach(state);

  return (
    <Why state={state}>
      {/* Long reasons wrap instead of pushing the table wider. */}
      <Badge className={cn("h-auto max-w-full text-left whitespace-normal", className)} variant={variant} {...focus}>
        <Icon aria-hidden="true" className="shrink-0" data-icon="inline-start" />
        {stateText(state, t)}
      </Badge>
    </Why>
  );
}

/** The state where there is no room for its words, which then stand under the name. */
export function WorkStateIcon({ state }: WorkStateProps) {
  const { t } = useTranslation("work");
  const { Icon, color } = lookOf(state);
  const { className, ...focus } = reach(state);

  return (
    <Why state={state}>
      <span aria-label={stateText(state, t)} className={cn("inline-flex", color, className)} role="img" {...focus}>
        <Icon aria-hidden="true" className="size-4" />
      </span>
    </Why>
  );
}
