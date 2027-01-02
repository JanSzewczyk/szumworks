import { toast } from "@szum-tech/design-system";
import type { AnswerInput, DecisionInput } from "@szumworks/shared/schemas/run";
import { useMutation } from "@tanstack/react-query";
import { tasksQueryOptions } from "~/features/tasks";
import { queryClient, unwrap } from "~/lib/query-client";
import { runsQueryOptions } from "../api/query-options";
import { answerRun, decideRun, mergeRun, retryRun, stopRun } from "../api/runs";

export type RunAction =
  | { type: "answer"; input: AnswerInput }
  | { type: "decide"; input: DecisionInput }
  | { type: "merge" }
  | { type: "retry" }
  | { type: "stop" };

function send(runId: string, action: RunAction) {
  switch (action.type) {
    case "answer":
      return answerRun(runId, action.input);
    case "decide":
      return decideRun(runId, action.input);
    case "merge":
      return mergeRun(runId);
    case "retry":
      return retryRun(runId);
    default:
      return stopRun(runId);
  }
}

/** Everything a run changes outside itself: its task follows it. */
function refreshRuns(): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: runsQueryOptions().queryKey }),
    queryClient.invalidateQueries({ queryKey: tasksQueryOptions().queryKey })
  ]);
}

/** Runs one of the user's actions on a run and shows what the server refused. */
export function useRunAction(runId: string) {
  return useMutation({
    mutationFn: (action: RunAction) => unwrap(send(runId, action)),
    onError: (error) => toast.error(error.message),
    /** After a refusal too: the run has usually moved on. */
    onSettled: refreshRuns
  });
}
