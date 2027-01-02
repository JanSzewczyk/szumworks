import { toast } from "@szum-tech/design-system";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { getClaudeUsage } from "../api/claude-usage";
import { claudeUsageQueryOptions } from "../api/query-options";

export function useRefreshClaudeUsage() {
  return useMutation({
    mutationFn: () => unwrap(getClaudeUsage({ refresh: true })),
    onError: (error) => toast.error(error.message),
    onSuccess: (fresh) => queryClient.setQueryData(claudeUsageQueryOptions().queryKey, fresh)
  });
}
