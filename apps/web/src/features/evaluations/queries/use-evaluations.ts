import type { Evaluations } from "@szumworks/shared/schemas/evaluation";
import { CaseState, EvaluationStatus } from "@szumworks/shared/types/evaluation";
import { useSuspenseQuery } from "@tanstack/react-query";
import { REFRESH_MS } from "~/lib/query-client";
import { evaluationsQueryOptions } from "../api/query-options";

const RUNNING_MS = 3000;

function isMoving(data: Evaluations | undefined): boolean {
  return Boolean(
    data?.cases.some((item) => item.state === CaseState.CHECKING) ||
      data?.evaluations.some((item) => item.status === EvaluationStatus.RUNNING)
  );
}

/** Asks more often while a case is checked or an evaluation runs. */
export function useWatchedEvaluations(): Evaluations {
  return useSuspenseQuery({
    ...evaluationsQueryOptions(),
    refetchInterval: (query) => (isMoving(query.state.data) ? RUNNING_MS : REFRESH_MS),
    refetchOnWindowFocus: true
  }).data;
}

export function useEvaluations(): Evaluations {
  return useSuspenseQuery(evaluationsQueryOptions()).data;
}
