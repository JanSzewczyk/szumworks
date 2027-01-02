import type { Run } from "@szumworks/shared/schemas/run";
import { useQuery } from "@tanstack/react-query";
import { runDiffQueryOptions } from "../api/query-options";

export function useRunDiff(run: Run, isTrial?: boolean) {
  return useQuery(runDiffQueryOptions(run, isTrial));
}
