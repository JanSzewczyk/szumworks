export const ProjectStatus = {
  NEEDS_FIX: "needs-fix",
  READY: "ready",
  UNCHECKED: "unchecked"
} as const;

export const FolderState = {
  MISSING: "missing",
  OK: "ok"
} as const;

export const LineKind = {
  DISCOVERY: "discovery",
  FEATURES: "features",
  MAINTENANCE: "maintenance"
} as const;

export type LineKind = (typeof LineKind)[keyof typeof LineKind];

export const GateStatus = {
  FAILED: "failed",
  INTERRUPTED: "interrupted",
  PASSED: "passed",
  RUNNING: "running"
} as const;

export const StepStatus = {
  FAILED: "failed",
  PASSED: "passed",
  PENDING: "pending",
  RUNNING: "running",
  SKIPPED: "skipped"
} as const;

/** What a source of the scan is about. */
export const ScanField = {
  DEPENDS_ON: "depends-on",
  ENV: "env",
  GATE: "gate",
  PREPARE: "prepare",
  START: "start",
  START_URL: "start-url",
  TECHNOLOGY: "technology"
} as const;

export type ScanField = (typeof ScanField)[keyof typeof ScanField];
