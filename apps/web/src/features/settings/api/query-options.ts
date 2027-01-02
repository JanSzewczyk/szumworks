import { queryOptions } from "@tanstack/react-query";
import { getLanguageSetting } from "~/lib/language-api";
import { unwrap } from "~/lib/query-client";
import { getIdentity } from "./identity";
import { getSystemStatus } from "./system";

export function identityQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(getIdentity()), queryKey: ["identity"] });
}

export function systemStatusQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(getSystemStatus()), queryKey: ["system-status"] });
}

export function languageQueryOptions() {
  return queryOptions({ queryFn: () => unwrap(getLanguageSetting()), queryKey: ["language"] });
}
