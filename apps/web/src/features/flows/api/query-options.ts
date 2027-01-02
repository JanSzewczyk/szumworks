import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { listFlows } from "./flows";

export function flowsQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(listFlows()), queryKey: ["flows"] });
}
