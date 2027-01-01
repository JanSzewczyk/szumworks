import { AsyncLocalStorage } from "node:async_hooks";

import { configureSync, getConsoleSink, getJsonLinesFormatter, type LogRecord, type Sink } from "@logtape/logtape";
import { getPrettyFormatter } from "@logtape/pretty";
import { redactByField } from "@logtape/redaction";
import { serializeError } from "serialize-error";

const SENSITIVE_FIELDS = [
  /pass(?:code|phrase|word)$/i,
  /secret$/i,
  /token$/i,
  /credentials?$/i,
  /(?:api|private|secret|access)[-_]?key$/i,
  /^(?:proxy-)?authorization$/i,
  /^(?:set-)?cookies?$/i,
  /^session(?:[-_]?id)?$/i
];

/** `redactByField` drops an Error's stack and cause, so errors become plain objects first. */
export function redacted(sink: Sink): Sink {
  const redactedSink = redactByField(sink, SENSITIVE_FIELDS);
  return (record: LogRecord) => {
    const properties = Object.fromEntries(
      Object.entries(record.properties).map(([key, value]) => [
        key,
        value instanceof Error ? serializeError(value) : value
      ])
    );
    redactedSink({ ...record, properties });
  };
}

export function configureLogging(options: { isDev: boolean; level: "debug" | "info" | "warning" | "error" }): void {
  const formatter = options.isDev ? getPrettyFormatter({ properties: true }) : getJsonLinesFormatter();
  configureSync({
    reset: true,
    contextLocalStorage: new AsyncLocalStorage(),
    sinks: { console: redacted(getConsoleSink({ formatter })) },
    loggers: [
      { category: "app", lowestLevel: options.level, sinks: ["console"] },
      { category: ["logtape", "meta"], lowestLevel: "warning", sinks: ["console"] }
    ]
  });
}
