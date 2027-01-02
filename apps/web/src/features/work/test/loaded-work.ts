import type { WorkItem } from "@szumworks/shared/schemas/work";

import { queryClient } from "~/lib/query-client";
import { workQueryOptions } from "../api/query-options";

/** What the loader of the page, or a later refresh, has fetched. */
export function loadWork(work: Array<WorkItem>): void {
  queryClient.setQueryData(workQueryOptions().queryKey, work);
}
