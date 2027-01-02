import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { listTasks } from "./tasks";

export function tasksQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(listTasks()), queryKey: ["tasks"] });
}
