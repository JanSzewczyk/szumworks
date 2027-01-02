import type { Limits } from "@szumworks/shared/schemas/team";
import { MemberRole, Permission } from "@szumworks/shared/types/team";

const { READ, EDIT_CODE, EDIT_TESTS, RUN_COMMANDS, RUN_APP, WRITE_NOTES, ADD_CARDS } = Permission;

/** The most a role may do. A member can only take permissions away. */
export const ROLE_PERMISSIONS: Record<MemberRole, ReadonlyArray<Permission>> = {
  [MemberRole.DEVELOPER]: [READ, EDIT_CODE, EDIT_TESTS, RUN_COMMANDS],
  [MemberRole.TESTER]: [READ, EDIT_TESTS, RUN_COMMANDS],
  [MemberRole.REVIEWER]: [READ, RUN_COMMANDS],
  [MemberRole.QA]: [READ, RUN_COMMANDS, RUN_APP],
  [MemberRole.RESEARCHER]: [READ, WRITE_NOTES],
  [MemberRole.ARCHITECT]: [READ, WRITE_NOTES],
  [MemberRole.SPECIALIST]: [READ, ADD_CARDS]
};

export const DEFAULT_LIMITS: Limits = { maxCostUsd: 5, maxTurns: 60, model: "sonnet", timeoutMinutes: 30 };

/** Roles the scan chooses an agent for in each module. */
export const MODULE_ROLES = [MemberRole.DEVELOPER, MemberRole.TESTER, MemberRole.REVIEWER, MemberRole.QA] as const;
