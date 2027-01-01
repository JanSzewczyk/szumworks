import { type ClaudeLimit, ClaudeLimitKind, getLanguage } from "@szumworks/shared";

import { ui } from "~/i18n/index.ts";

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
  const text = ui().claudeUsage;
  if (kind === ClaudeLimitKind.SESSION) return text.session;
  if (kind === ClaudeLimitKind.WEEKLY_ALL) return text.weekly;
  if (kind === ClaudeLimitKind.WEEKLY_SCOPED) return scope ? text.weeklyFor(scope) : text.weekly;
  return [kind.replaceAll("_", " "), scope].filter(Boolean).join(" · ");
}

export function shortLimitLabel(limit: ClaudeLimit): string {
  const text = ui().claudeUsage;
  if (limit.kind === ClaudeLimitKind.SESSION) return text.sessionShort;
  return limit.kind === ClaudeLimitKind.WEEKLY_ALL ? text.weeklyShort : limitLabel(limit);
}

/** Time left until `resetsAt`, in its two largest units, or `null` when it has passed. */
export function timeLeft(resetsAt: string, now: number): string | null {
  const minutes = Math.ceil((new Date(resetsAt).getTime() - now) / MINUTE_MS);
  if (minutes <= 0) return null;
  const units = ui().claudeUsage.units;
  const parts = [
    { unit: units.day, value: Math.floor(minutes / MINUTES_IN_DAY) },
    { unit: units.hour, value: Math.floor((minutes % MINUTES_IN_DAY) / MINUTES_IN_HOUR) },
    { unit: units.minute, value: minutes % MINUTES_IN_HOUR }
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
