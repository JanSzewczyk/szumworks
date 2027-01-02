import { ApiPath } from "@szumworks/shared/constants/api";

/** Address of a screenshot the run keeps as evidence. */
export function screenUrl(runId: string, evidenceId: number): string {
  return `${ApiPath.RUNS}/${encodeURIComponent(runId)}/evidence/${evidenceId}`;
}
