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
