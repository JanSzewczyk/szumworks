import type { WorkItem } from "@szumworks/shared/schemas/work";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { Refresh } from "~/lib/query-client";
import { workQueryOptions } from "../api/query-options";

/** What the foreman and the guard do and have before them, in the order of the queue. */
export function useWork(refresh?: Refresh): Array<WorkItem> {
  return useSuspenseQuery({ ...workQueryOptions(), ...refresh }).data;
}
