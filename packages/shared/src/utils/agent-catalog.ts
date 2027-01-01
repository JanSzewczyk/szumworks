import type { AgentCatalog, CatalogEntry } from "@szumworks/shared/schemas/agent-catalog";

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
