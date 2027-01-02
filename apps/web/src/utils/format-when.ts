import { formatClockTime, formatDay } from "@szumworks/shared/i18n/language";
import i18next from "i18next";

function isSameDay(at: string, day: Date): boolean {
  return new Date(at).toDateString() === day.toDateString();
}

/** "today at 15:03" where there is room, and the shortest that still says when elsewhere. */
export function formatWhen(at: string, now: Date, { short = false }: { short?: boolean } = {}): string {
  const time = formatClockTime(at);
  if (isSameDay(at, now)) return short ? time : i18next.t("common:when.today", { time });
  if (isSameDay(at, new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) {
    return short ? i18next.t("common:when.yesterdayShort") : i18next.t("common:when.yesterday", { time });
  }
  return formatDay(at, now);
}

/**
 * When work that starts by itself is planned: the shortest that still says when. Once the hour has passed it waits only
 * for the next look.
 */
export function formatPlanned(at: string, now: Date): string {
  if (Date.parse(at) <= now.getTime()) return i18next.t("common:when.soon");
  const time = formatClockTime(at);
  if (isSameDay(at, now)) return time;
  const isTomorrow = isSameDay(at, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  return isTomorrow ? i18next.t("common:when.tomorrow", { time }) : formatDay(at, now);
}
