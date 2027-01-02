import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import {
  type AnswerInput,
  type DecisionInput,
  type FileChange,
  FileChangeListSchema,
  type Run,
  type RunDetails,
  RunDetailsSchema,
  type RunEvent,
  RunEventSchema,
  RunListSchema,
  RunSchema,
  type RunSummary
} from "@szumworks/shared/schemas/run";

import { request } from "~/lib/request";

/** Asks Claude Code about its plugins and signs of life first, and a merge talks to GitHub. */
const SLOW_MS = 120_000;
const RECONNECT_MS = 3000;
/** A new connection gets the whole log at once; the page draws it once. */
const BATCH_MS = 100;

/** `root` is where runs of another kind are read from: trials of evaluations have their own. */
function runPath(id: string, root: string = ApiPath.RUNS): string {
  return `${root}/${encodeURIComponent(id)}`;
}

function act(path: string, body: unknown = {}): Promise<Result<Run>> {
  return request("Run", path, (data) => RunSchema.parse(data), { body, method: "POST", timeoutMs: SLOW_MS });
}

export function listRuns(projectId?: string): Promise<Result<Array<RunSummary>>> {
  const path = projectId === undefined ? ApiPath.RUNS : `${ApiPath.RUNS}?${new URLSearchParams({ projectId })}`;
  return request("Runs", path, (body) => RunListSchema.parse(body));
}

/** Where the runs of trials of evaluations are read from. */
export const TRIAL_RUNS = `${ApiPath.EVALUATIONS}/runs`;

export function getRun(id: string, root?: string): Promise<Result<RunDetails>> {
  return request("Run", runPath(id, root), (body) => RunDetailsSchema.parse(body));
}

export function getRunDiff(id: string, root?: string): Promise<Result<Array<FileChange>>> {
  return request("Changes", `${runPath(id, root)}/diff`, (body) => FileChangeListSchema.parse(body));
}

export function startRun(taskId: string): Promise<Result<Run>> {
  return act(ApiPath.RUNS, { taskId });
}

export function stopRun(id: string): Promise<Result<Run>> {
  return act(`${runPath(id)}/stop`);
}

export function retryRun(id: string): Promise<Result<Run>> {
  return act(`${runPath(id)}/retry`);
}

export function answerRun(id: string, input: AnswerInput): Promise<Result<Run>> {
  return act(`${runPath(id)}/answer`, input);
}

export function decideRun(id: string, input: DecisionInput): Promise<Result<Run>> {
  return act(`${runPath(id)}/decision`, input);
}

export function mergeRun(id: string): Promise<Result<Run>> {
  return act(`${runPath(id)}/merge`);
}

type RunWatcher = {
  /** New lines of the log, and lines that replace the ones with the same id. */
  onLog(events: Array<RunEvent>): void;
  /** The run itself changed and is to be read again. */
  onChange(): void;
};

/** Follows a run until the returned function is called. */
export function watchRun(id: string, { onLog, onChange }: RunWatcher, root?: string): () => void {
  let source: EventSource | null = null;
  let reconnect: ReturnType<typeof setTimeout> | undefined;
  let flush: ReturnType<typeof setTimeout> | undefined;
  let batch: Array<RunEvent> = [];

  function connect(): void {
    source = new EventSource(`${runPath(id, root)}/events`);
    source.addEventListener("log", ({ data }: MessageEvent<string>) => {
      batch.push(RunEventSchema.parse(JSON.parse(data)));
      flush ??= setTimeout(() => {
        flush = undefined;
        const events = batch;
        batch = [];
        onLog(events);
      }, BATCH_MS);
    });
    source.addEventListener("change", onChange);
    /** The run may have moved on before the connection was there. */
    source.addEventListener("open", onChange);
    source.addEventListener("error", () => {
      /** The browser comes back by itself after a lost connection, but not after a refused one. */
      if (source?.readyState === EventSource.CLOSED) reconnect = setTimeout(connect, RECONNECT_MS);
    });
  }

  connect();
  return () => {
    source?.close();
    clearTimeout(reconnect);
    clearTimeout(flush);
  };
}
