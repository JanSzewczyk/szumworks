import { Badge, Spinner, Tooltip, TooltipContent, TooltipTrigger } from "@szum-tech/design-system";
import { CalendarClockIcon, CircleXIcon, ClockIcon, HandIcon, PauseIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

/** Where a piece of work of the foreman or the guard stands. */
export type WorkStateValue =
  /** `text` is the current step. */
  | { phase: "working"; text: string }
  /** It starts by itself; `why` says what it waits for. */
  | { phase: "queued"; why?: string }
  /** It will not start without a change, for which `text` gives the reason. */
  | { phase: "held"; text: string; waitsForUser: boolean; detail?: string }
  /** What a check found. */
  | { phase: "problem"; text: string }
  /** `text` is the time. */
  | { phase: "planned"; text: string };

/** Long reasons wrap instead of pushing the table wider. */
const WRAPPED = "h-auto max-w-full text-left whitespace-normal";

type WorkStateProps = {
  state: WorkStateValue;
};

export function WorkState({ state }: WorkStateProps) {
  const { t } = useTranslation("work");

  switch (state.phase) {
    case "working":
      return (
        <Badge className={WRAPPED}>
          <Spinner aria-hidden="true" className="shrink-0" data-icon="inline-start" />
          {state.text}
        </Badge>
      );
    case "queued": {
      const look = (
        <>
          <ClockIcon aria-hidden="true" className="shrink-0" data-icon="inline-start" />
          {t("queued")}
        </>
      );
      if (!state.why) return <Badge variant="secondary">{look}</Badge>;
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge className="relative z-10" tabIndex={0} variant="secondary">
              {look}
            </Badge>
          </TooltipTrigger>
          <TooltipContent>{state.why}</TooltipContent>
        </Tooltip>
      );
    }
    case "held": {
      const Icon = state.waitsForUser ? HandIcon : PauseIcon;
      return (
        <Badge className={WRAPPED} variant="warning">
          <Icon aria-hidden="true" className="shrink-0" data-icon="inline-start" />
          {state.text}
        </Badge>
      );
    }
    case "problem":
      return (
        <Badge className={WRAPPED} variant="error">
          <CircleXIcon aria-hidden="true" className="shrink-0" data-icon="inline-start" />
          {state.text}
        </Badge>
      );
    default:
      return (
        <Badge className={WRAPPED} variant="outline">
          <CalendarClockIcon aria-hidden="true" className="shrink-0" data-icon="inline-start" />
          {state.text}
        </Badge>
      );
  }
}
