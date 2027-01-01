import { ApiPath } from "@szumworks/shared/api";
import { type ClaudeUsage, ClaudeUsageSchema } from "@szumworks/shared/claude-usage";
import type { Result } from "@szumworks/shared/service-error";

import { request } from "./request";

/** Reading twice in a row, `claude` may need longer than an ordinary request. */
const TIMEOUT_MS = 70_000;

type ClaudeUsageOptions = {
  /** Asks Claude again instead of taking the server's recent answer. */
  refresh?: boolean;
};

export function getClaudeUsage({ refresh = false }: ClaudeUsageOptions = {}): Promise<Result<ClaudeUsage>> {
  const path = refresh ? `${ApiPath.CLAUDE_USAGE}?refresh=1` : ApiPath.CLAUDE_USAGE;
  return request("Claude usage", path, (body) => ClaudeUsageSchema.parse(body), { timeoutMs: TIMEOUT_MS });
}
