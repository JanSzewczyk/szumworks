import { z } from "zod";

export const CatalogKind = {
  AGENT: "agent",
  SKILL: "skill"
} as const;

export type CatalogKind = (typeof CatalogKind)[keyof typeof CatalogKind];

export const CatalogSource = {
  PLUGIN: "plugin",
  USER: "user",
  PROJECT: "project"
} as const;

export type CatalogSource = (typeof CatalogSource)[keyof typeof CatalogSource];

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

export const CatalogSourceInfoSchema = z.object({
  source: z.enum(CatalogSource),
  origin: z.string(),
  folder: z.string(),
  /** Names of the plugins a marketplace lists. */
  plugins: z.array(z.string())
});

export type CatalogSourceInfo = z.infer<typeof CatalogSourceInfoSchema>;

export const AgentCatalogSchema = z.object({
  entries: z.array(CatalogEntrySchema),
  sources: z.array(CatalogSourceInfoSchema),
  /** Plugins installed from elsewhere, whose names therefore cannot be checked. */
  unreadPlugins: z.array(z.string()),
  errors: z.array(z.object({ file: z.string(), message: z.string() }))
});

export type AgentCatalog = z.infer<typeof AgentCatalogSchema>;

/** What a project may build its members on; with no project, what every project may. */
export function catalogFor(catalog: AgentCatalog, projectId: string | null): AgentCatalog {
  const entries = catalog.entries.filter((entry) => entry.projectId === null || entry.projectId === projectId);
  return { ...catalog, entries };
}

function words(name: string): Array<string> {
  return (name.split(":").at(-1) ?? "").split("-");
}

function squash(text: string): string {
  return text.toLowerCase().replaceAll(/[^a-z0-9]/g, "");
}

/**
 * Current names that an old one most likely became: the same name elsewhere first, then shared words,
 * preferring a definition that mentions the old plugin (`nextjs:` → a description that says Next.js).
 */
export function suggestNames(name: string, kind: CatalogEntry["kind"], entries: Array<CatalogEntry>): Array<string> {
  const wanted = words(name);
  const prefix = name.includes(":") ? squash(name.split(":")[0] ?? "") : "";
  const scored = entries
    .filter((entry) => entry.kind === kind)
    .map((entry) => {
      const shared = words(entry.name).filter((word) => wanted.includes(word)).length;
      const same = words(entry.name).join("-") === wanted.join("-");
      const mentions = prefix !== "" && squash(`${entry.name} ${entry.description}`).includes(prefix);
      return { name: entry.name, score: shared === 0 ? 0 : (same ? 100 : 0) + shared * 2 + (mentions ? 1 : 0) };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const [best] = scored;
  /** With an exact match the rest is noise. */
  return [
    ...new Set(scored.filter((item) => (best?.score ?? 0) < 100 || item.score >= 100).map((item) => item.name))
  ].slice(0, 3);
}

export const NameKind = {
  AGENT: "agent",
  SKILL: "skill",
  PLUGIN: "plugin"
} as const;

export const NameFindingSchema = z.object({
  projectId: z.string(),
  projectName: z.string(),
  /** Where the name is written: a file and key, or a team member. */
  place: z.string(),
  kind: z.enum(NameKind),
  name: z.string(),
  suggestions: z.array(z.string())
});

export type NameFinding = z.infer<typeof NameFindingSchema>;

export const NameFindingListSchema = z.array(NameFindingSchema);
