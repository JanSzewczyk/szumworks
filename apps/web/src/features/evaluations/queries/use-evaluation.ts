import type { EvaluationDetails } from "@szumworks/shared/schemas/evaluation";
import { EvaluationStatus } from "@szumworks/shared/types/evaluation";
import { useSuspenseQuery } from "@tanstack/react-query";
import { REFRESH_MS } from "~/lib/query-client";
import { evaluationQueryOptions } from "../api/query-options";

const RUNNING_MS = 3000;

export function useEvaluation(id: string): EvaluationDetails {
  return useSuspenseQuery({
    ...evaluationQueryOptions(id),
    refetchInterval: (query) => (query.state.data?.status === EvaluationStatus.RUNNING ? RUNNING_MS : REFRESH_MS),
    refetchOnWindowFocus: true
  }).data;
}
