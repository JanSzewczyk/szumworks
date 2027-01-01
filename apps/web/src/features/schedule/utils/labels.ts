import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { Check } from "@szumworks/shared/schemas/check";
import { CheckOutcome } from "@szumworks/shared/types/check";
import i18next from "i18next";

const OUTCOME_VARIANTS = {
  [CheckOutcome.OK]: "success",
  [CheckOutcome.PROBLEM]: "error",
  [CheckOutcome.UNKNOWN]: "warning"
} as const;

export function checkState({ running, outcome }: Check) {
  if (running) return { label: i18next.t("common:running"), variant: "primary" } as const;
  return outcome
    ? { label: i18next.t(`schedule:outcomes.${outcome}`), variant: OUTCOME_VARIANTS[outcome] }
    : ({ label: i18next.t("schedule:never"), variant: "default" } as const);
}

export function formatTime(value: string | null): string {
  return value ? formatDateTime(value, "short") : "–";
}
