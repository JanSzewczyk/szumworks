import { EvidenceSource, ImprovementSize, ImprovementState } from "@szumworks/shared/types/improvement";
import i18next from "i18next";
import { z } from "zod";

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
