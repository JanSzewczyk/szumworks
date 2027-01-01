import { toast } from "@szum-tech/design-system";
import type { Run, RunEvent } from "@szumworks/shared/run";
import type { Result } from "@szumworks/shared/service-error";
import { useMutation } from "@tanstack/react-query";
import * as React from "react";

import { queries, queryClient, unwrap } from "~/api/queries";
import { watchRun } from "~/api/runs";

/** Everything a run changes outside itself: its task follows it. */
function refreshRuns(): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queries.runs().queryKey }),
    queryClient.invalidateQueries({ queryKey: queries.tasks().queryKey })
  ]);
}

/** Runs one of the user's actions on a run and shows what the server refused. */
export function useRunAction() {
  return useMutation({
    mutationFn: (request: () => Promise<Result<Run>>) => unwrap(request()),
    onError: (error) => toast.error(error.message),
    /** After a refusal too: the run has usually moved on. */
    onSettled: refreshRuns
  });
}

/** The log of a run as it grows, and a fresh copy of the run whenever it changes. */
export function useRunLog(runId: string): Array<RunEvent> {
  const [log, setLog] = React.useState<ReadonlyMap<number, RunEvent>>(new Map());

  React.useEffect(
    () =>
      watchRun(runId, {
        onChange: () => void queryClient.invalidateQueries({ queryKey: queries.run(runId).queryKey }),
        onLog: (events) =>
          setLog((current) => new Map([...current, ...events.map((event) => [event.id, event] as const)]))
      }),
    [runId]
  );

  return [...log.values()].sort((a, b) => a.id - b.id);
}
