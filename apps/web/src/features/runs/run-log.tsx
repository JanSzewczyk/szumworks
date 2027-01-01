import {
  Button,
  Spinner,
  Timeline,
  TimelineConnector,
  TimelineContent,
  TimelineDescription,
  TimelineDot,
  TimelineHeader,
  TimelineItem,
  TimelineTime,
  TimelineTitle
} from "@szum-tech/design-system";
import { formatClockTime } from "@szumworks/shared/i18n/language";
import type { RunEvent } from "@szumworks/shared/schemas/run";
import { RunEventKind } from "@szumworks/shared/types/run";
import { MessageSquareIcon, ShieldAlertIcon, SquareTerminalIcon, WrenchIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { formatDuration } from "~/components/format";

const ICONS = {
  [RunEventKind.COMMAND]: SquareTerminalIcon,
  [RunEventKind.MESSAGE]: MessageSquareIcon,
  [RunEventKind.REFUSED]: ShieldAlertIcon,
  [RunEventKind.TOOL]: WrenchIcon
} as const;

/** Lines drawn at once. `Timeline` takes minutes over a thousand, and a long step has as many. */
const PAGE = 100;
const NEAR_BOTTOM_PX = 40;

type LogLineProps = {
  event: RunEvent;
};

function exitCodeOf(event: RunEvent): number {
  return event.exitCode ?? 0;
}

/** When it happened, how long it took and, for a command that failed, with what code. */
function LogTime({ event }: LogLineProps) {
  const { t } = useTranslation("runs");
  const code = exitCodeOf(event);

  return (
    <TimelineTime dateTime={event.at}>
      {formatClockTime(event.at)}
      {event.durationMs === null ? "" : `, ${formatDuration(event.durationMs)}`}
      {code === 0 ? "" : `, ${t("log.exitCode", { code })}`}
    </TimelineTime>
  );
}

/** What was run, used or refused. A message is its own title. */
function LogTitle({ event }: LogLineProps) {
  const { t } = useTranslation("runs");

  switch (event.kind) {
    case RunEventKind.MESSAGE:
      return null;
    case RunEventKind.COMMAND:
      return (
        <TimelineTitle className="wrap-anywhere">
          <code className="text-code">{event.command}</code>
        </TimelineTitle>
      );
    case RunEventKind.REFUSED:
      return <TimelineTitle className="wrap-anywhere">{t("log.refused", { tool: event.tool ?? "" })}</TimelineTitle>;
    default:
      return <TimelineTitle className="wrap-anywhere">{event.tool}</TimelineTitle>;
  }
}

/** The words of the line; the output of a command stays folded. */
function LogText({ event }: LogLineProps) {
  const { t } = useTranslation("runs");
  if (event.text === "") return null;

  return (
    <TimelineDescription className="wrap-anywhere whitespace-pre-wrap">
      {event.kind === RunEventKind.COMMAND ? (
        <details>
          <summary className="text-small cursor-pointer">{t("log.output")}</summary>
          <pre className="text-code mt-2 max-h-64 overflow-auto whitespace-pre-wrap">{event.text}</pre>
        </details>
      ) : (
        event.text
      )}
    </TimelineDescription>
  );
}

function LogLine({ event }: LogLineProps) {
  const Icon = ICONS[event.kind];
  const alarms = event.kind === RunEventKind.REFUSED || exitCodeOf(event) !== 0;

  return (
    <TimelineItem className="pb-0">
      <TimelineDot>
        <Icon aria-hidden className={alarms ? "text-error size-3" : "size-3"} />
      </TimelineDot>
      <TimelineConnector />
      <TimelineContent className="min-w-0">
        <TimelineHeader>
          <LogTime event={event} />
          <LogTitle event={event} />
        </TimelineHeader>
        <LogText event={event} />
      </TimelineContent>
    </TimelineItem>
  );
}

type RunLogProps = {
  events: Array<RunEvent>;
  /** The step still writes to it. */
  running: boolean;
};

/** The log of one step. It follows new lines as long as the reader stays at its end. */
export function RunLog({ events, running }: RunLogProps) {
  const { t } = useTranslation("runs");
  /** First line of an older part of the log; `null` keeps to its end. */
  const [pinned, setPinned] = React.useState<number | null>(null);
  const box = React.useRef<HTMLDivElement>(null);
  const follows = React.useRef(true);
  const newest = Math.max(0, events.length - PAGE);
  const start = pinned ?? newest;
  const last = events.at(-1);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new last line is what moves the log.
  React.useEffect(() => {
    if (running && follows.current && pinned === null) box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [last, running, pinned]);

  if (events.length === 0) {
    return <p className="text-mute">{running ? t("log.waiting") : t("log.none")}</p>;
  }
  return (
    <div
      aria-label={t("log.title")}
      className="border-border max-h-128 overflow-y-auto rounded border p-4"
      onScroll={({ currentTarget }) => {
        const { clientHeight, scrollHeight, scrollTop } = currentTarget;
        follows.current = scrollHeight - scrollTop - clientHeight < NEAR_BOTTOM_PX;
      }}
      ref={box}
      role="region"
      tabIndex={0}
    >
      {start > 0 ? (
        <Button className="mb-4" onClick={() => setPinned(Math.max(0, start - PAGE))} size="sm" variant="outline">
          {t("log.earlier")}
        </Button>
      ) : null}
      <Timeline className="gap-4 [--timeline-dot-size:1.5rem]">
        {events.slice(start, start + PAGE).map((event) => (
          <LogLine event={event} key={event.id} />
        ))}
      </Timeline>
      {start < newest ? (
        <Button
          className="mt-4"
          onClick={() => setPinned(start + PAGE < newest ? start + PAGE : null)}
          size="sm"
          variant="outline"
        >
          {t("log.later")}
        </Button>
      ) : null}
      {running && pinned === null ? <Spinner aria-label={t("log.running")} className="mt-4" /> : null}
    </div>
  );
}
