export const MemberRole = {
  ARCHITECT: "architect",
  DEVELOPER: "developer",
  QA: "qa",
  RESEARCHER: "researcher",
  REVIEWER: "reviewer",
  SPECIALIST: "specialist",
  TESTER: "tester"
} as const;

export type MemberRole = (typeof MemberRole)[keyof typeof MemberRole];

export const Permission = {
  ADD_CARDS: "add-cards",
  EDIT_CODE: "edit-code",
  EDIT_TESTS: "edit-tests",
  READ: "read",
  RUN_APP: "run-app",
  RUN_COMMANDS: "run-commands",
  WRITE_NOTES: "write-notes"
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];

export const BaseKind = {
  AGENT: "agent",
  COMMAND: "command",
  NONE: "none",
  SKILL: "skill"
} as const;

export type BaseKind = (typeof BaseKind)[keyof typeof BaseKind];

export const MemberModel = {
  HAIKU: "haiku",
  OPUS: "opus",
  SONNET: "sonnet"
} as const;

export type MemberModel = (typeof MemberModel)[keyof typeof MemberModel];

export const Origin = {
  DEFAULT: "default",
  MEMBER: "member",
  TEMPLATE: "template"
} as const;

export type Origin = (typeof Origin)[keyof typeof Origin];

/** The agents that exist from the first start; the key finds one whatever the user calls it. */
export const BuiltinAgent = {
  ARCHITECT: "architect",
  CODEBASE_SURVEYOR: "codebase-surveyor",
  DOCS_RESEARCHER: "docs-researcher",
  HISTORY_ANALYST: "history-analyst",
  HUNTER: "hunter",
  PLAN_REVIEWER: "plan-reviewer",
  RISK_ANALYST: "risk-analyst",
  SPEC_VERIFIER: "spec-verifier",
  TRIAGE: "triage"
} as const;

export type BuiltinAgent = (typeof BuiltinAgent)[keyof typeof BuiltinAgent];
