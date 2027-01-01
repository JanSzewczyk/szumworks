import { CatalogKind, CatalogSource, NameKind } from "@szumworks/shared/types/agent-catalog";
import { z } from "zod";

export const CatalogEntrySchema = z.object({
  description: z.string(),
  file: z.string(),
  kind: z.enum(CatalogKind),
  model: z.string().nullable(),
  /** `plugin:name` for a plugin's entry, otherwise the bare name. */
  name: z.string(),
  /** Marketplace or project the entry comes from. */
  origin: z.string(),
  /** Set for a project's own definitions, which only that project can use. */
  projectId: z.string().nullable(),
  source: z.enum(CatalogSource),
  tools: z.string().nullable()
});

export type CatalogEntry = z.infer<typeof CatalogEntrySchema>;

export const CatalogSourceInfoSchema = z.object({
  folder: z.string(),
  origin: z.string(),
  /** Names of the plugins a marketplace lists. */
  plugins: z.array(z.string()),
  source: z.enum(CatalogSource)
});

export type CatalogSourceInfo = z.infer<typeof CatalogSourceInfoSchema>;

export const AgentCatalogSchema = z.object({
  entries: z.array(CatalogEntrySchema),
  errors: z.array(z.object({ file: z.string(), message: z.string() })),
  sources: z.array(CatalogSourceInfoSchema),
  /** Plugins installed from elsewhere, whose names therefore cannot be checked. */
  unreadPlugins: z.array(z.string())
});

export type AgentCatalog = z.infer<typeof AgentCatalogSchema>;

export const NameFindingSchema = z.object({
  kind: z.enum(NameKind),
  name: z.string(),
  /** Where the name is written: a file and key, or a team member. */
  place: z.string(),
  projectId: z.string(),
  projectName: z.string(),
  suggestions: z.array(z.string())
});

export type NameFinding = z.infer<typeof NameFindingSchema>;

export const NameFindingListSchema = z.array(NameFindingSchema);
