import type { RunEvent } from "@szumworks/shared/schemas/run";
import * as React from "react";
import { queryClient } from "~/lib/query-client";
import { runQueryOptions, trialRunQueryOptions } from "../api/query-options";
import { TRIAL_RUNS, watchRun } from "../api/runs";

/** The log of a run as it grows, and a fresh copy of the run whenever it changes. */
export function useRunLog(runId: string, isTrial = false): Array<RunEvent> {
  const [log, setLog] = React.useState<ReadonlyMap<number, RunEvent>>(new Map());

  React.useEffect(() => {
    const { queryKey } = isTrial ? trialRunQueryOptions(runId) : runQueryOptions(runId);
    return watchRun(
      runId,
      {
        onChange: () => void queryClient.invalidateQueries({ queryKey }),
        onLog: (events) =>
          setLog((current) => new Map([...current, ...events.map((event) => [event.id, event] as const)]))
      },
      isTrial ? TRIAL_RUNS : undefined
    );
  }, [runId, isTrial]);

  return [...log.values()].sort((a, b) => a.id - b.id);
}
