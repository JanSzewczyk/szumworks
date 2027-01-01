export const ClaudeUsageStatus = {
  OK: "ok",
  SIGNED_OUT: "signed-out",
  UNAVAILABLE: "unavailable"
} as const;

export type ClaudeUsageStatus = (typeof ClaudeUsageStatus)[keyof typeof ClaudeUsageStatus];

/** The kinds the page names. Claude may send others, so `kind` stays a plain string. */
export const ClaudeLimitKind = {
  SESSION: "session",
  WEEKLY_ALL: "weekly_all",
  WEEKLY_SCOPED: "weekly_scoped"
} as const;
