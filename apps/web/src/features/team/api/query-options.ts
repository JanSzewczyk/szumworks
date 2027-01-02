import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { getAgentCatalog, getMemberDefaults, getNameCheck, getTeam, listTemplates } from "./team";

export function teamQueryOptions(projectId: string) {
  return queryOptions({ queryFn: () => unwrap(getTeam(projectId)), queryKey: ["team", projectId] });
}

export function templatesQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(listTemplates()), queryKey: ["templates"] });
}

export function catalogQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(getAgentCatalog()), queryKey: ["catalog"] });
}

export function nameCheckQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(getNameCheck()), queryKey: ["name-check"] });
}

export function memberDefaultsQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(getMemberDefaults()), queryKey: ["member-defaults"] });
}
