import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { getCaseDraft, getEvaluation, getEvaluations } from "./evaluations";

export function evaluationsQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(getEvaluations()), queryKey: ["evaluations"] });
}

export function evaluationQueryOptions(id: string) {
  return queryOptions({ queryFn: () => unwrap(getEvaluation(id)), queryKey: ["evaluations", id] });
}

export function caseDraftQueryOptions(runId: string) {
  return queryOptions({
    meta: { isExtra: true },
    queryFn: () => unwrap(getCaseDraft(runId)),
    queryKey: ["case-draft", runId]
  });
}
