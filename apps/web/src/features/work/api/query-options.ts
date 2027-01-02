import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { listWork } from "./work";

export function workQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(listWork()), queryKey: ["work"] });
}
