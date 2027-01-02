import { MemberRole } from "@szumworks/shared/team";
import i18next from "i18next";
import { z } from "zod";

/** Work the factory does in a project at regular intervals. Each kind is also the flow of its runs. */
export const RoutineKind = {
  COVERAGE: "coverage",
  DEAD_CODE: "dead-code",
  DEPENDENCIES: "dependencies",
  REPOSITORY: "repository",
  TRIAGE: "triage"
} as const;

export type RoutineKind = (typeof RoutineKind)[keyof typeof RoutineKind];

/** The order on screen; Biome sorts the keys above. */
export const ROUTINE_KINDS: ReadonlyArray<RoutineKind> = [
  RoutineKind.DEPENDENCIES,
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
  repository: 91,
  triage: 1
};

/** The skill a routine follows. The member brings its model, limits and permissions. */
export const ROUTINE_SKILLS: Partial<Record<RoutineKind, string>> = {
  coverage: "typescript:coverage-gaps",
  "dead-code": "typescript:dead-code",
  dependencies: "code-quality:update-deps"
};

/** Who may be assigned, the usual choice first. An empty list means the server does it without a model. */
export const ROUTINE_ROLES: Record<RoutineKind, ReadonlyArray<MemberRole>> = {
  coverage: [MemberRole.TESTER, MemberRole.REVIEWER],
  "dead-code": [MemberRole.REVIEWER, MemberRole.TESTER],
  dependencies: [MemberRole.DEVELOPER],
  repository: [],
  triage: [MemberRole.SPECIALIST]
};

export const RoutineSettingsSchema = z.strictObject({
  enabled: z.boolean(),
  intervalDays: z
    .number()
    .int()
    .min(1, { error: () => i18next.t("validation:routineInterval") })
    .max(366, { error: () => i18next.t("validation:routineInterval") }),
  /** `null` leaves the choice to the team's roles. */
  memberId: z.string().nullable()
});

export type RoutineSettings = z.infer<typeof RoutineSettingsSchema>;

export const RoutineSchema = RoutineSettingsSchema.extend({
  kind: z.enum(RoutineKind),
  lastRunAt: z.iso.datetime().nullable(),
  /** Why it could not start the last time, or nothing. */
  message: z.string(),
  nextRunAt: z.iso.datetime().nullable(),
  projectId: z.string(),
  /** The latest run, which holds the result. */
  runId: z.string().nullable()
});

export type Routine = z.infer<typeof RoutineSchema>;

export const RoutineListSchema = z.array(RoutineSchema);
