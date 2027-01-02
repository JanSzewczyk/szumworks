import type { Task } from "@szumworks/shared/schemas/task";
import { useSuspenseQuery } from "@tanstack/react-query";
import { REFRESH_MS } from "~/lib/query-client";
import { tasksQueryOptions } from "../api/query-options";

/** `isPaused` stops the refreshing, judged on the tasks at hand. */
export function useTasks(isPaused: (tasks: Array<Task>) => boolean = () => false): Array<Task> {
  return useSuspenseQuery({
    ...tasksQueryOptions(),
    refetchInterval: (query) => (isPaused(query.state.data ?? []) ? false : REFRESH_MS),
    refetchOnWindowFocus: (query) => !isPaused(query.state.data ?? [])
  }).data;
}
