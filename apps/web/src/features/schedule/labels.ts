import { type Check, CheckOutcome, formatDateTime } from "@szumworks/shared";

import { ui } from "~/i18n/index.ts";

const OUTCOME_VARIANTS = {
  [CheckOutcome.OK]: "success",
  [CheckOutcome.PROBLEM]: "error",
  [CheckOutcome.UNKNOWN]: "warning"
} as const;

export function checkState({ running, outcome }: Check) {
  const text = ui().schedule;
  if (running) return { label: ui().common.running, variant: "primary" } as const;
  return outcome
    ? { label: text.outcomes[outcome], variant: OUTCOME_VARIANTS[outcome] }
    : ({ label: text.never, variant: "default" } as const);
}

export function formatTime(value: string | null): string {
  return value ? formatDateTime(value, "short") : "–";
}
