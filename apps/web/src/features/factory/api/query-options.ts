import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { getFactory, listRoutines } from "./factory";

export function factoryQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(getFactory()), queryKey: ["factory"] });
}

export function routinesQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(listRoutines()), queryKey: ["routines"] });
}
