import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { getBoard, getTaskCard } from "./board";

export function boardQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(getBoard()), queryKey: ["board"] });
}

/** Not kept after the panel closes: the publish dialog has to show the card as it is. */
export function taskCardQueryOptions(taskId: string) {
  return queryOptions({ gcTime: 0, queryFn: () => unwrap(getTaskCard(taskId)), queryKey: ["task-card", taskId] });
}
