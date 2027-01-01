import type { Outcome } from "@szumworks/shared/schemas/run";

export const EMPTY_OUTCOME: Outcome = {
  bugAt: null,
  bugNote: "",
  ci: null,
  mergeCommit: null,
  revertCommit: null,
  revertedAt: null
};
