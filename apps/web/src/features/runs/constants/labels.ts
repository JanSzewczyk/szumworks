import { CiState, RunStatus, RunStepStatus } from "@szumworks/shared/types/run";

export const RUN_VARIANTS = {
  [RunStatus.BLOCKED]: "error",
  [RunStatus.CLOSED]: "default",
  [RunStatus.DISCARDED]: "default",
  [RunStatus.MERGED]: "success",
  [RunStatus.PLANNED]: "success",
  [RunStatus.PUBLISHED]: "primary",
  [RunStatus.REPORTED]: "success",
  [RunStatus.RUNNING]: "primary",
  [RunStatus.STOPPED]: "default",
  [RunStatus.WAITING_ANSWER]: "warning",
  [RunStatus.WAITING_DECISION]: "warning",
  [RunStatus.WAITING_GITHUB]: "default",
  [RunStatus.WAITING_LIMIT]: "default",
  [RunStatus.WAITING_SLOT]: "default"
} as const;

export const CI_VARIANTS = {
  [CiState.FAILED]: "error",
  [CiState.NONE]: "default",
  [CiState.PASSED]: "success",
  [CiState.PENDING]: "primary"
} as const;

/** Runs the user can stop: everything that goes on, or will go on by itself. */
export const STOPPABLE = new Set<RunStatus>([
  RunStatus.RUNNING,
  RunStatus.WAITING_ANSWER,
  RunStatus.WAITING_GITHUB,
  RunStatus.WAITING_LIMIT,
  RunStatus.WAITING_SLOT
]);

/** Colours of a step's indicator. Forced, because the stepper colours it by its place before or after the open step. */
export const STEP_CLASSES = {
  [RunStepStatus.FAILED]: "border-error! bg-error! text-error-foreground!",
  [RunStepStatus.INTERRUPTED]: "border-warning! bg-warning! text-warning-foreground!",
  [RunStepStatus.PASSED]: "border-success! bg-success! text-success-foreground!",
  [RunStepStatus.RUNNING]: "border-primary! bg-background! text-foreground!",
  [RunStepStatus.SKIPPED]: "border-border! bg-muted! text-muted-foreground!",
  [RunStepStatus.WAITING]: "border-warning! bg-background! text-foreground!",
  pending: "border-border! bg-background! text-muted-foreground!"
} as const;
