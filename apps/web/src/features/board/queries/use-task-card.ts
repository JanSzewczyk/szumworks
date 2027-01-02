import type { TaskCard } from "@szumworks/shared/schemas/board";
import { useQuery } from "@tanstack/react-query";
import { taskCardQueryOptions } from "../api/query-options";

/** The panel works without it, so a failure only leaves the section out. */
export function useTaskCard(taskId: string | undefined): TaskCard | undefined {
  return useQuery({ ...taskCardQueryOptions(taskId ?? ""), enabled: Boolean(taskId) }).data;
}
