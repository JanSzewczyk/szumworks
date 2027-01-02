import type { CatalogEntry } from "@szumworks/shared/schemas/agent-catalog";

/** `plugin:name` without the plugin. */
export function shortName(name: string): string {
  return name.slice(name.indexOf(":") + 1);
}

type Group = {
  /** The plugin, or where an entry without one comes from. */
  heading: string;
  entries: Array<CatalogEntry>;
};

/**
 * What matches the search, by plugin. A description mentions other entries, so the ones found by their name go first.
 * A base is known by its name alone, so each name is there once.
 */
export function groupEntries(entries: Array<CatalogEntry>, search: string): Array<Group> {
  const needle = search.trim().toLowerCase();
  const groups = new Map<string, Map<string, CatalogEntry>>();
  for (const entry of entries) {
    if (!`${entry.name} ${entry.description}`.toLowerCase().includes(needle)) continue;
    const heading = entry.name.includes(":") ? entry.name.slice(0, entry.name.indexOf(":")) : entry.origin;
    const group = groups.get(heading) ?? new Map<string, CatalogEntry>();
    if (!group.has(entry.name)) group.set(entry.name, entry);
    groups.set(heading, group);
  }
  function isNamed({ name }: CatalogEntry): boolean {
    return name.toLowerCase().includes(needle);
  }
  function byName(a: CatalogEntry, b: CatalogEntry): number {
    return Number(isNamed(b)) - Number(isNamed(a));
  }
  return [...groups]
    .map(([heading, group]) => ({ entries: [...group.values()].toSorted(byName), heading }))
    .toSorted(
      (a, b) => Number(b.entries.some(isNamed)) - Number(a.entries.some(isNamed)) || a.heading.localeCompare(b.heading)
    );
}
