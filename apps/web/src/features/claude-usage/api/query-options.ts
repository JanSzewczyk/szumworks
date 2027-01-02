import { queryOptions } from "@tanstack/react-query";
import { unwrap } from "~/lib/query-client";
import { getClaudeUsage } from "./claude-usage";

/** `isExtra`: a failed refresh says nothing about the page, so `StaleNotice` skips it. */
export function claudeUsageQueryOptions() {
  return queryOptions({ meta: { isExtra: true }, queryFn: () => unwrap(getClaudeUsage()), queryKey: ["claude-usage"] });
}
