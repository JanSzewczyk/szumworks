import { useQuery } from "@tanstack/react-query";
import { live } from "~/lib/query-client";
import { claudeUsageQueryOptions } from "../api/query-options";

const REFRESH_MS = 5 * 60_000;

export function useClaudeUsage() {
  return useQuery({ ...claudeUsageQueryOptions(), ...live(REFRESH_MS) });
}
