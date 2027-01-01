import { CaseState, EvaluationStatus, TrialOutcome } from "@szumworks/shared/types/evaluation";

export const CASE_VARIANTS = {
  [CaseState.BLIND]: "warning",
  [CaseState.BROKEN]: "error",
  [CaseState.CHECKING]: "primary",
  [CaseState.READY]: "success"
} as const;

export const EVALUATION_VARIANTS = {
  [EvaluationStatus.DONE]: "success",
  [EvaluationStatus.RUNNING]: "primary",
  [EvaluationStatus.STOPPED]: "warning"
} as const;

export const OUTCOME_VARIANTS = {
  [TrialOutcome.ASKED]: "warning",
  [TrialOutcome.FAILED]: "error",
  [TrialOutcome.PASSED]: "success",
  [TrialOutcome.VOID]: "secondary"
} as const;
