export const ImprovementState = { ACCEPTED: "accepted", PROPOSED: "proposed", REJECTED: "rejected" } as const;

export type ImprovementState = (typeof ImprovementState)[keyof typeof ImprovementState];

export const ImprovementSize = { LARGE: "large", MEDIUM: "medium", SMALL: "small" } as const;

export type ImprovementSize = (typeof ImprovementSize)[keyof typeof ImprovementSize];

/** Where a piece of evidence comes from. Each was read or measured by the server. */
export const EvidenceSource = {
  /** A page of the running app: a broken accessibility rule or a slow load. */
  APP: "app",
  /** Files that are repaired again and again. */
  HISTORY: "history",
  ISSUE: "issue",
  NOTE: "note"
} as const;

export type EvidenceSource = (typeof EvidenceSource)[keyof typeof EvidenceSource];
