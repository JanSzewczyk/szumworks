import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { Check } from "@szumworks/shared/schemas/check";
import { CheckOutcome } from "@szumworks/shared/types/check";
import i18next from "i18next";
import { CircleCheckIcon, CircleDashedIcon, CircleXIcon, ClockIcon, TriangleAlertIcon } from "lucide-react";

const OUTCOMES = {
  [CheckOutcome.OK]: { icon: CircleCheckIcon, variant: "success" },
  [CheckOutcome.PROBLEM]: { icon: CircleXIcon, variant: "error" },
  [CheckOutcome.UNKNOWN]: { icon: TriangleAlertIcon, variant: "warning" }
} as const;

/** What came of a check, or that it has not run yet. */
export function outcomeState(outcome: CheckOutcome | null) {
  return outcome
    ? { ...OUTCOMES[outcome], label: i18next.t(`schedule:outcomes.${outcome}`) }
    : ({ icon: CircleDashedIcon, label: i18next.t("schedule:never"), variant: "secondary" } as const);
}

/** `icon` is `null` while the check runs: a spinner stands in its place. */
export function checkState({ running, runningSince, outcome }: Check) {
  if (!running) return outcomeState(outcome);
  return runningSince === null
    ? ({ icon: ClockIcon, label: i18next.t("schedule:waiting"), variant: "secondary" } as const)
    : ({ icon: null, label: i18next.t("common:running"), variant: "primary" } as const);
}

export function formatTime(value: string | null): string {
  return value ? formatDateTime(value, "short") : "–";
}
