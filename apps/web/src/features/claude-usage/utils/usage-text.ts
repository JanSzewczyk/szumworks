import { getLanguage } from "@szumworks/shared/i18n/language";
import type { ClaudeLimit } from "@szumworks/shared/schemas/claude-usage";
import { ClaudeLimitKind } from "@szumworks/shared/types/claude-usage";
import i18next from "i18next";

const MINUTE_MS = 60_000;
const MINUTES_IN_HOUR = 60;
const MINUTES_IN_DAY = 24 * MINUTES_IN_HOUR;

/** The limits for the header: one per window, or the first one when Claude names none the page knows. */
export function headlineLimits(limits: Array<ClaudeLimit>): Array<ClaudeLimit> {
  const known = [ClaudeLimitKind.SESSION, ClaudeLimitKind.WEEKLY_ALL].flatMap(
    (kind) => limits.find((limit) => limit.kind === kind) ?? []
  );
  return known.length > 0 ? known : limits.slice(0, 1);
}

export function limitLabel({ kind, scope }: ClaudeLimit): string {
  if (kind === ClaudeLimitKind.SESSION) return i18next.t("claudeUsage:session");
  if (kind === ClaudeLimitKind.WEEKLY_ALL) return i18next.t("claudeUsage:weekly");
  if (kind === ClaudeLimitKind.WEEKLY_SCOPED)
    return scope ? i18next.t("claudeUsage:weeklyFor", { scope }) : i18next.t("claudeUsage:weekly");
  return [kind.replaceAll("_", " "), scope].filter(Boolean).join(" · ");
}

export function shortLimitLabel(limit: ClaudeLimit): string {
  if (limit.kind === ClaudeLimitKind.SESSION) return i18next.t("claudeUsage:sessionShort");
  return limit.kind === ClaudeLimitKind.WEEKLY_ALL ? i18next.t("claudeUsage:weeklyShort") : limitLabel(limit);
}

/** Time left until `resetsAt`, in its two largest units, or `null` when it has passed. */
export function timeLeft(resetsAt: string, now: number): string | null {
  const minutes = Math.ceil((new Date(resetsAt).getTime() - now) / MINUTE_MS);
  if (minutes <= 0) return null;
  const parts = [
    { unit: i18next.t("claudeUsage:units.day"), value: Math.floor(minutes / MINUTES_IN_DAY) },
    { unit: i18next.t("claudeUsage:units.hour"), value: Math.floor((minutes % MINUTES_IN_DAY) / MINUTES_IN_HOUR) },
    { unit: i18next.t("claudeUsage:units.minute"), value: minutes % MINUTES_IN_HOUR }
  ];
  const largest = parts.findIndex(({ value }) => value > 0);
  return parts
    .slice(largest, largest + 2)
    .filter(({ value }) => value > 0)
    .map(({ unit, value }) => `${value} ${unit}`)
    .join(" ");
}

/** An amount in minor units, such as cents, in the reader's format. */
export function formatMoney(minor: number, currency: string): string {
  const format = new Intl.NumberFormat(getLanguage(), { currency, style: "currency" });
  return format.format(minor / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2));
}
