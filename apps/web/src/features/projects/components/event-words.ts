import { formatClockTime, formatDay } from "@szumworks/shared/i18n/language";
import type { ProjectEvent } from "@szumworks/shared/schemas/activity";
import { ProjectEventKind } from "@szumworks/shared/types/activity";
import { CheckOutcome } from "@szumworks/shared/types/check";
import { GateStatus } from "@szumworks/shared/types/project";
import { useTranslation } from "react-i18next";

import { EventDay, eventDay } from "../utils/activity";

type GateEvent = Extract<ProjectEvent, { kind: "gate" }>;

/** The words for what happened and when, shared by the list and the project's page. */
export function useEventWords(now: Date) {
  const { t } = useTranslation(["projects", "schedule"]);

  function gate({ status }: GateEvent): string {
    if (status === GateStatus.PASSED) return t("events.gatePassed");
    return status === GateStatus.FAILED ? t("events.gateFailed") : t("events.gateInterrupted");
  }

  return {
    /** One line for the list: what kind of thing happened last. */
    brief(event: ProjectEvent, branch: string): string {
      switch (event.kind) {
        case ProjectEventKind.COMMIT:
          return t("latest.commit", { branch });
        case ProjectEventKind.GATE:
          return gate(event);
        case ProjectEventKind.CHECK:
          return t("latest.check", { check: t(`schedule:checks.${event.checkKind}`) });
        default:
          return t("latest.task");
      }
    },

    /** What happened and the detail of it. */
    full(event: ProjectEvent): { what: string; more: string } {
      switch (event.kind) {
        case ProjectEventKind.COMMIT:
          return { more: event.subject, what: event.commit };
        case ProjectEventKind.GATE: {
          const command = event.status === GateStatus.FAILED ? (event.failedCommand ?? "") : "";
          return { more: command, what: gate(event) };
        }
        case ProjectEventKind.CHECK: {
          const fallback = event.outcome === CheckOutcome.UNKNOWN ? t("events.checkUnknown") : t("events.checkProblem");
          return { more: event.message || fallback, what: t(`schedule:checks.${event.checkKind}`) };
        }
        default:
          return { more: event.title, what: t("latest.task") };
      }
    },

    /** "today at 15:03" where there is room, and the shortest that still says when elsewhere. */
    when(at: string, { short = false }: { short?: boolean } = {}): string {
      const time = formatClockTime(at);
      switch (eventDay(at, now)) {
        case EventDay.TODAY:
          return short ? time : t("when.today", { time });
        case EventDay.YESTERDAY:
          return short ? t("when.yesterdayShort") : t("when.yesterday", { time });
        default:
          return formatDay(at, now);
      }
    }
  };
}
