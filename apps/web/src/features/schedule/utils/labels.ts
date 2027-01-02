import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { Check } from "@szumworks/shared/schemas/check";
import { CheckOutcome } from "@szumworks/shared/types/check";
import i18next from "i18next";
import { CircleCheckIcon, CircleDashedIcon, CircleXIcon, TriangleAlertIcon } from "lucide-react";

const OUTCOMES = {
  [CheckOutcome.OK]: { icon: CircleCheckIcon, variant: "success" },
  [CheckOutcome.PROBLEM]: { icon: CircleXIcon, variant: "error" },
  [CheckOutcome.UNKNOWN]: { icon: TriangleAlertIcon, variant: "warning" }
} as const;

/** `icon` is `null` while the check runs: a spinner stands in its place. */
export function checkState({ running, outcome }: Check) {
  if (running) return { icon: null, label: i18next.t("common:running"), variant: "primary" } as const;
  return outcome
    ? { ...OUTCOMES[outcome], label: i18next.t(`schedule:outcomes.${outcome}`) }
    : ({ icon: CircleDashedIcon, label: i18next.t("schedule:never"), variant: "secondary" } as const);
}

export function formatTime(value: string | null): string {
  return value ? formatDateTime(value, "short") : "–";
}
