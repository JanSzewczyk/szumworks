import { Spinner } from "@szum-tech/design-system";
import type { ProjectEvent } from "@szumworks/shared/schemas/activity";
import { ProjectEventKind } from "@szumworks/shared/types/activity";
import { CheckOutcome } from "@szumworks/shared/types/check";
import { GateStatus } from "@szumworks/shared/types/project";
import { CircleCheckIcon, CircleXIcon, GitCommitHorizontalIcon, ListTodoIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useEventWords } from "./event-words";

function EventIcon({ event }: { event: ProjectEvent }) {
  const { t } = useTranslation("projects");
  const common = { className: "size-4 shrink-0", role: "img" };

  switch (event.kind) {
    case ProjectEventKind.COMMIT:
      return (
        <GitCommitHorizontalIcon
          {...common}
          aria-label={t("events.commit")}
          className="text-muted-foreground size-4 shrink-0"
        />
      );
    case ProjectEventKind.TASK:
      return (
        <ListTodoIcon {...common} aria-label={t("events.task")} className="text-muted-foreground size-4 shrink-0" />
      );
    case ProjectEventKind.GATE:
      if (event.status === GateStatus.RUNNING) return <Spinner aria-label={t("marks.running")} />;
      if (event.status === GateStatus.PASSED)
        return <CircleCheckIcon {...common} aria-label={t("marks.passed")} className="text-success size-4 shrink-0" />;
      if (event.status === GateStatus.INTERRUPTED) {
        return (
          <TriangleAlertIcon
            {...common}
            aria-label={t("marks.interrupted")}
            className="text-warning-text size-4 shrink-0"
          />
        );
      }
      return <CircleXIcon {...common} aria-label={t("marks.failed")} className="text-error size-4 shrink-0" />;
    default:
      return event.outcome === CheckOutcome.UNKNOWN ? (
        <TriangleAlertIcon
          {...common}
          aria-label={t("marks.unchecked")}
          className="text-warning-text size-4 shrink-0"
        />
      ) : (
        <CircleXIcon {...common} aria-label={t("marks.problem")} className="text-error size-4 shrink-0" />
      );
  }
}

type RecentEventsProps = {
  events: Array<ProjectEvent>;
  now?: Date;
};

export function RecentEvents({ events, now = new Date() }: RecentEventsProps) {
  const words = useEventWords(now);

  return (
    <ul className="flex flex-col">
      {events.map((event) => {
        const { what, more } = words.full(event);
        return (
          <li
            className="border-border flex items-center gap-3 py-2 not-first:border-t first:pt-0"
            key={`${event.kind}:${event.at}:${what}:${more}`}
          >
            <EventIcon event={event} />
            <span className="text-body-sm min-w-0 flex-1 truncate" title={more ? `${what} ${more}` : what}>
              {what}
              {more ? <span className="text-muted-foreground"> {more}</span> : null}
            </span>
            <span className="text-small shrink-0 tabular-nums">{words.when(event.at, { short: true })}</span>
          </li>
        );
      })}
    </ul>
  );
}
