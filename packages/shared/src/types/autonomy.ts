export const AutonomyCondition = {
  /** Enough changes in a row approved by the user without fixes. */
  APPROVALS: "approvals",
  /** The project's own checks are green on the main branch. */
  GATE: "gate",
  /** CI of the main branch is green. None at all is not green. */
  MAIN_CI: "main-ci",
  /** What the last automatic merge led to is known, and it was good. */
  PREVIOUS: "previous",
  /** The main branch requires checks before a merge. Unknown is not protected. */
  PROTECTION: "protection"
} as const;

export type AutonomyCondition = (typeof AutonomyCondition)[keyof typeof AutonomyCondition];

/** What else has to hold for one change, right before it is merged. */
export const MergeCheck = {
  /** CI is green on the commit that is merged. */
  CI: "ci",
  /** Only patch versions of development tools, and only in the dependency files. */
  CLASS: "class",
  /** The pull request still ends with the commit that was checked. */
  COMMIT: "commit",
  /** The gate was green on exactly this content. */
  GATE: "change-gate",
  /** Nothing else has been merged since the change was checked. */
  MAIN_MOVED: "main-moved",
  /** A member judged the change and had no objection. */
  REVIEW: "review"
} as const;

export type MergeCheck = (typeof MergeCheck)[keyof typeof MergeCheck];

export const LoweredReason = {
  BUG: "bug",
  /** The main branch turned red on the merge. */
  CI_RED: "ci-red",
  REVERTED: "reverted"
} as const;

export type LoweredReason = (typeof LoweredReason)[keyof typeof LoweredReason];
