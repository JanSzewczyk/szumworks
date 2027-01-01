export const RunStatus = {
  BLOCKED: "blocked",
  /** The pull request was closed on GitHub without merging. */
  CLOSED: "closed",
  DISCARDED: "discarded",
  MERGED: "merged",
  /** A feature whose approved plan has become slices. */
  PLANNED: "planned",
  /** The pull request is open and waits for CI and for the user. */
  PUBLISHED: "published",
  /** A routine that ended with a report and no change. */
  REPORTED: "reported",
  RUNNING: "running",
  STOPPED: "stopped",
  WAITING_ANSWER: "waiting-answer",
  WAITING_DECISION: "waiting-decision",
  /** GitHub does not answer; publishing is tried again. */
  WAITING_GITHUB: "waiting-github",
  /** The Claude subscription's limit is used up until `resumeAt`. */
  WAITING_LIMIT: "waiting-limit",
  /** A limit of the factory leaves no room for it now; it goes on by itself when there is. */
  WAITING_SLOT: "waiting-slot"
} as const;

export type RunStatus = (typeof RunStatus)[keyof typeof RunStatus];

export const RunStepStatus = {
  FAILED: "failed",
  /** Cut short by a stop, a restart or a used-up subscription limit. */
  INTERRUPTED: "interrupted",
  PASSED: "passed",
  RUNNING: "running",
  SKIPPED: "skipped",
  /** Waits for the user or for GitHub. */
  WAITING: "waiting"
} as const;

export type RunStepStatus = (typeof RunStepStatus)[keyof typeof RunStepStatus];

/** Why a run does not go on. Codes, so the interface can say it in either language. */
export const FailureCode = {
  AGENT_BLOCKED: "agent-blocked",
  AGENT_FAILED: "agent-failed",
  BASELINE_RED: "baseline-red",
  /** The run works in a container and Docker is not there. It never goes on outside. */
  CONTAINER_MISSING: "container-missing",
  COST_LIMIT: "cost-limit",
  GITHUB_FAILED: "github-failed",
  INTERNAL: "internal",
  INVALID_RESULT: "invalid-result",
  NO_CHANGES: "no-changes",
  PLUGIN_MISSING: "plugin-missing",
  PREPARE_FAILED: "prepare-failed",
  PUBLISH_FAILED: "publish-failed",
  SIGNED_OUT: "signed-out",
  TEAM_CHANGED: "team-changed",
  TIME_LIMIT: "time-limit",
  TURN_LIMIT: "turn-limit",
  WORKTREE_FAILED: "worktree-failed"
} as const;

export type FailureCode = (typeof FailureCode)[keyof typeof FailureCode];

export const AgentStatus = { BLOCKED: "blocked", DONE: "done", QUESTION: "question" } as const;

export type AgentStatus = (typeof AgentStatus)[keyof typeof AgentStatus];

export const FindingSeverity = { BLOCKING: "blocking", MINOR: "minor" } as const;

export type FindingSeverity = (typeof FindingSeverity)[keyof typeof FindingSeverity];

/** What a claim can be proved with. The server looks for it itself and drops what it does not find. */
export const EvidenceKind = { COMMAND: "command", SCREENSHOT: "screenshot", TEST: "test" } as const;

export type EvidenceKind = (typeof EvidenceKind)[keyof typeof EvidenceKind];

export const RunEventKind = { COMMAND: "command", MESSAGE: "message", REFUSED: "refused", TOOL: "tool" } as const;

export type RunEventKind = (typeof RunEventKind)[keyof typeof RunEventKind];

export const DecisionKind = { APPROVE: "approve", DISCARD: "discard", MERGE: "merge", SEND_BACK: "send-back" } as const;

export type DecisionKind = (typeof DecisionKind)[keyof typeof DecisionKind];

export const CiState = { FAILED: "failed", NONE: "none", PASSED: "passed", PENDING: "pending" } as const;

export type CiState = (typeof CiState)[keyof typeof CiState];

export const ChangeKind = { ADDED: "added", DELETED: "deleted", MODIFIED: "modified", RENAMED: "renamed" } as const;

export type ChangeKind = (typeof ChangeKind)[keyof typeof ChangeKind];
