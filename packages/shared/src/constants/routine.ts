import { RoutineKind } from "@szumworks/shared/types/routine";
import { MemberRole } from "@szumworks/shared/types/team";

/** The order on screen; Biome sorts the keys above. */
export const ROUTINE_KINDS: ReadonlyArray<RoutineKind> = [
  RoutineKind.DISCOVERY,
  RoutineKind.DEPENDENCIES,
  RoutineKind.DEV_TOOLS,
  RoutineKind.COVERAGE,
  RoutineKind.DEAD_CODE,
  RoutineKind.REPOSITORY,
  RoutineKind.TRIAGE
];

/** In days, as literals: each one names its text in the page's `schedule` namespace. */
export const ROUTINE_INTERVALS = [1, 7, 14, 30, 91] as const;

export const DEFAULT_ROUTINE_DAYS: Record<RoutineKind, number> = {
  coverage: 14,
  "dead-code": 30,
  dependencies: 7,
  "dev-tools": 7,
  discovery: 7,
  repository: 91,
  triage: 1
};

/** The skill a routine follows. The member brings its model, limits and permissions. */
export const ROUTINE_SKILLS: Partial<Record<RoutineKind, string>> = {
  coverage: "typescript:coverage-gaps",
  "dead-code": "typescript:dead-code",
  dependencies: "code-quality:update-deps"
};

/**
 * What the search for improvements goes by. A skill that is not installed is left out, and the report says so: a
 * proposal needs evidence of the server, not a skill.
 */
export const DISCOVERY_SKILLS: ReadonlyArray<string> = [
  "testing:accessibility-audit",
  "nextjs:lighthouse-audit",
  "nextjs:performance-optimization"
];

/** Who may be assigned, the usual choice first. An empty list means the server does it without a model. */
export const ROUTINE_ROLES: Record<RoutineKind, ReadonlyArray<MemberRole>> = {
  coverage: [MemberRole.TESTER, MemberRole.REVIEWER],
  "dead-code": [MemberRole.REVIEWER, MemberRole.TESTER],
  dependencies: [MemberRole.DEVELOPER],
  "dev-tools": [MemberRole.DEVELOPER],
  discovery: [MemberRole.SPECIALIST],
  repository: [],
  triage: [MemberRole.SPECIALIST]
};
