import { ProjectEventKind } from "@szumworks/shared/types/activity";
import { CheckKind, CheckOutcome } from "@szumworks/shared/types/check";
import { GateStatus } from "@szumworks/shared/types/project";
import { z } from "zod";

const at = z.iso.datetime();

export const ProjectEventSchema = z.discriminatedUnion("kind", [
  z.object({ at, commit: z.string(), kind: z.literal(ProjectEventKind.COMMIT), subject: z.string() }),
  z.object({
    at,
    failedCommand: z.string().nullable(),
    kind: z.literal(ProjectEventKind.GATE),
    status: z.enum(GateStatus)
  }),
  z.object({
    at,
    checkKind: z.enum(CheckKind),
    kind: z.literal(ProjectEventKind.CHECK),
    /** What the check said; kept only for its last run, so empty for an older one. */
    message: z.string(),
    outcome: z.enum(CheckOutcome)
  }),
  z.object({ at, kind: z.literal(ProjectEventKind.TASK), taskId: z.string(), title: z.string() })
]);

export type ProjectEvent = z.infer<typeof ProjectEventSchema>;

/** One number per week of `ActivityOverview.weeks`. */
const weekly = z.array(z.number().int().nonnegative());

export const ProjectActivitySchema = z.object({
  /** Check and day pairs: a check that ran many times in a day counts once. */
  checks: weekly,
  /** Commits on the main branch; `null` when the branch cannot be read. */
  commits: weekly.nullable(),
  /** Newest first. */
  events: z.array(ProjectEventSchema),
  /** When the gate that runs now began; `null` when none runs. */
  gateStartedAt: at.nullable(),
  projectId: z.string(),
  /** Tasks created. */
  tasks: weekly
});

export type ProjectActivity = z.infer<typeof ProjectActivitySchema>;

export const ActivityOverviewSchema = z.object({
  projects: z.array(ProjectActivitySchema),
  /** The Monday each week begins on, oldest first; the last one is this week. */
  weeks: z.array(at)
});

export type ActivityOverview = z.infer<typeof ActivityOverviewSchema>;

/** What GitHub says about a repository; everything is `null` for a remote elsewhere. */
export const RepositoryDetailsSchema = z.object({
  description: z.string().nullable(),
  homepage: z.string().nullable(),
  release: z.object({ tag: z.string(), url: z.string() }).nullable()
});

export type RepositoryDetails = z.infer<typeof RepositoryDetailsSchema>;
