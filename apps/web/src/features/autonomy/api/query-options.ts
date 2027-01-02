import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { getAutonomy, getContainer, listDiscovery, listImprovements } from "./autonomy";

/** The settings load with their own section: GitHub and Docker may take a while to answer. */
export function autonomyQueryOptions() {
  return queryOptions({ meta: { isExtra: true }, queryFn: () => unwrap(getAutonomy()), queryKey: ["autonomy"] });
}

export function containerQueryOptions() {
  return queryOptions({ meta: { isExtra: true }, queryFn: () => unwrap(getContainer()), queryKey: ["container"] });
}

export function discoveryQueryOptions() {
  return queryOptions({ meta: { isExtra: true }, queryFn: () => unwrap(listDiscovery()), queryKey: ["discovery"] });
}

export function improvementsQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(listImprovements()), queryKey: ["improvements"] });
}
