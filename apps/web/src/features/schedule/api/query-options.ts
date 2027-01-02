import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { listChecks } from "./checks";

export function checksQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(listChecks()), queryKey: ["checks"] });
}
