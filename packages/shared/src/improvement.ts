import i18next from "i18next";
import { z } from "zod";

/** Proposals of one run, and of one project that wait for an answer. The server holds to it, whatever a model sends. */
export const MAX_PROPOSALS = 3;

export const ImprovementState = { ACCEPTED: "accepted", PROPOSED: "proposed", REJECTED: "rejected" } as const;

export type ImprovementState = (typeof ImprovementState)[keyof typeof ImprovementState];

export const ImprovementSize = { LARGE: "large", MEDIUM: "medium", SMALL: "small" } as const;

export type ImprovementSize = (typeof ImprovementSize)[keyof typeof ImprovementSize];

/** Where a piece of evidence comes from. Each was read or measured by the server. */
export const EvidenceSource = {
  /** A page of the running app: a broken accessibility rule or a slow load. */
  APP: "app",
  /** Files that are repaired again and again. */
  HISTORY: "history",
  ISSUE: "issue",
  NOTE: "note"
} as const;

export type EvidenceSource = (typeof EvidenceSource)[keyof typeof EvidenceSource];

export const ImprovementEvidenceSchema = z.object({
  /** The server's name of it, the same in every run. */
  id: z.string(),
  source: z.enum(EvidenceSource),
  text: z.string(),
  url: z.string().nullable()
});

export type ImprovementEvidence = z.infer<typeof ImprovementEvidenceSchema>;

export const ImprovementSchema = z.object({
  createdAt: z.iso.datetime(),
  decidedAt: z.iso.datetime().nullable(),
  evidence: z.array(ImprovementEvidenceSchema),
  id: z.string(),
  projectId: z.string(),
  runId: z.string(),
  size: z.enum(ImprovementSize),
  state: z.enum(ImprovementState),
  taskId: z.string(),
  title: z.string()
});

export type Improvement = z.infer<typeof ImprovementSchema>;

export const ImprovementListSchema = z.array(ImprovementSchema);

export const ImprovementAnswerSchema = z.strictObject({ isAccepted: z.boolean() });

export const DiscoverySettingsSchema = z.strictObject({
  /** A folder of notes about the project, read and never written. Empty until the user sets one. */
  notesFolder: z
    .string()
    .trim()
    .refine((folder) => folder === "" || folder.startsWith("/"), { error: () => i18next.t("validation:notesFolder") })
});

export type DiscoverySettings = z.infer<typeof DiscoverySettingsSchema>;

export const ProjectDiscoverySchema = DiscoverySettingsSchema.extend({
  /** Of the proposals of the last thirty days, how many are done. */
  done: z.number().int(),
  projectId: z.string(),
  proposals: z.number().int()
});

export type ProjectDiscovery = z.infer<typeof ProjectDiscoverySchema>;

export const ProjectDiscoveryListSchema = z.array(ProjectDiscoverySchema);
