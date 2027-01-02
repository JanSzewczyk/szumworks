import { useQuery } from "@tanstack/react-query";
import { caseDraftQueryOptions } from "../api/query-options";

export function useCaseDraft(runId: string) {
  return useQuery({ ...caseDraftQueryOptions(runId), refetchOnMount: true });
}
