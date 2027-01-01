import { z } from "zod";

export const CatalogKind = {
  AGENT: "agent",
  SKILL: "skill"
} as const;

export const CatalogSource = {
  PLUGIN: "plugin",
  USER: "user",
  PROJECT: "project"
} as const;

export const CatalogEntrySchema = z.object({
  kind: z.enum(CatalogKind),
  /** `plugin:name` for a plugin's entry, otherwise the bare name. */
  name: z.string(),
  description: z.string(),
  tools: z.string().nullable(),
  model: z.string().nullable(),
  source: z.enum(CatalogSource),
  /** Marketplace or project the entry comes from. */
  origin: z.string(),
  /** Set for a project's own definitions, which only that project can use. */
  projectId: z.string().nullable(),
  file: z.string()
});

export type CatalogEntry = z.infer<typeof CatalogEntrySchema>;

export const AgentCatalogSchema = z.object({
  entries: z.array(CatalogEntrySchema),
  errors: z.array(z.object({ file: z.string(), message: z.string() }))
});

export type AgentCatalog = z.infer<typeof AgentCatalogSchema>;

/** What a project may build its members on; with no project, what every project may. */
export function catalogFor({ entries, errors }: AgentCatalog, projectId: string | null): AgentCatalog {
  return { entries: entries.filter((entry) => entry.projectId === null || entry.projectId === projectId), errors };
}
