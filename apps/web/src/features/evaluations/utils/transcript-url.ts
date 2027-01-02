import { ApiPath } from "@szumworks/shared/constants/api";

/** Address of the transcript of a run that belongs to a trial. */
export function transcriptUrl(runId: string, transcriptPath: string): string {
  const file = transcriptPath.slice(transcriptPath.lastIndexOf("/") + 1);
  return [ApiPath.EVALUATIONS, "runs", encodeURIComponent(runId), "transcripts", encodeURIComponent(file)].join("/");
}
