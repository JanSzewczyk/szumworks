import type { AgentCatalog, CatalogEntry } from "@szumworks/shared/schemas/agent-catalog";
import type { MemberBase } from "@szumworks/shared/schemas/team";
import { BaseKind } from "@szumworks/shared/types/team";

/** What a project may build its members on; with no project, what every project may. */
export function catalogFor(catalog: AgentCatalog, projectId: string | null): AgentCatalog {
  const entries = catalog.entries.filter((entry) => entry.projectId === null || entry.projectId === projectId);
  return { ...catalog, entries };
}

/** An agent or a skill that the catalog of the project, or the common one with no project, does not have. */
export function isBaseMissing({ kind, ref }: MemberBase, catalog: AgentCatalog, projectId: string | null): boolean {
  if (kind !== BaseKind.AGENT && kind !== BaseKind.SKILL) return false;
  return !catalogFor(catalog, projectId).entries.some((entry) => entry.kind === kind && entry.name === ref);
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
