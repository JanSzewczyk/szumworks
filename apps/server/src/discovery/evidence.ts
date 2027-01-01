import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import type { ImprovementEvidence } from "@szumworks/shared/schemas/improvement";
import { EvidenceSource } from "@szumworks/shared/types/improvement";
import i18next from "i18next";
import type { Worktree } from "#engine/worktree";

/**
 * Something the server itself has read or measured. `level` grows when there is more of the same, and `since` is when
 * it came about, where that is known: both tell new evidence from the old one under the same name.
 */
export type Evidence = ImprovementEvidence & { level: number; since: string | null };

/** What the member is shown of a piece of evidence. Only the evidence itself is kept. */
export type Material = { evidence: Evidence; text: string };

const HISTORY_DAYS = 180;
const MAX_PLACES = 10;
/** Repairs of one file before it is a place that often breaks, and before it has become worse. */
const REPAIRS = 3;
const REPAIR = /^(fix|hotfix|bugfix|revert|napraw\w*|popraw\w*)\b|\bfix(es|ed)?\b/i;
/** Changed along with nearly everything, which says nothing about them. */
const ACCOMPANYING = /(^|\/)(package(-lock)?\.json|[^/]*\.lock|[^/]*-lock\.\w+|CHANGELOG\.md|[^/]*\.snap)$/i;

/** Files that are repaired again and again, from the history of the commit the search begins with. */
export async function brokenPlaces(tree: Worktree, commit: string): Promise<Array<Material>> {
  const [error, output] = await tree.git([
    "-c",
    "core.quotePath=false",
    "log",
    "--no-merges",
    `--since=${HISTORY_DAYS}.days`,
    "--format=%x00%h %s",
    "--name-only",
    commit
  ]);
  if (error) throw error;
  const places = new Map<string, Array<string>>();
  for (const entry of output.split("\0").slice(1)) {
    const [head = "", ...files] = entry.split("\n").filter(Boolean);
    const subject = head.slice(head.indexOf(" ") + 1);
    if (!REPAIR.test(subject)) continue;
    for (const file of files) places.set(file, [...(places.get(file) ?? []), subject]);
  }
  return [...places]
    .filter(([file, { length }]) => {
      return length >= REPAIRS && !ACCOMPANYING.test(file) && existsSync(path.join(tree.folder, file));
    })
    .sort(([, a], [, b]) => b.length - a.length)
    .slice(0, MAX_PLACES)
    .map(([file, subjects]) => ({
      evidence: {
        id: `history:${file}`,
        level: Math.floor(subjects.length / REPAIRS),
        since: null,
        source: EvidenceSource.HISTORY,
        text: i18next.t("routine:proposal.repaired", { count: subjects.length, days: HISTORY_DAYS, file }),
        url: null
      },
      text: subjects.slice(0, 5).join("\n")
    }));
}

const MAX_NOTES = 40;
const MAX_NOTE_FILES = 2000;
const MAX_NOTE_BYTES = 200_000;
const MAX_SECTION = 1500;
const MAX_DEPTH = 6;

/** Whether one of two folders holds the other. The disk of a Mac does not tell letter case apart. */
function areNested(a: string, b: string): boolean {
  const [first = "", second = ""] = [a, b]
    .map((folder) => `${folder.toLowerCase().replace(/\/+$/, "")}/`)
    .sort((x, y) => x.length - y.length);
  return second.startsWith(first);
}

function real(folder: string): string {
  return existsSync(folder) ? realpathSync(folder) : path.resolve(folder);
}

/** Where the notes really are, or `null` when the folder is gone or holds more than notes: credentials, or our data. */
export function openNotes(folder: string, closed: ReadonlyArray<string>): string | null {
  if (!(path.isAbsolute(folder) && existsSync(folder) && statSync(folder).isDirectory())) return null;
  const root = realpathSync(folder);
  return closed.some((item) => areNested(real(item), root)) ? null : root;
}

/** Notes below a folder. Links and hidden folders are left out, so nothing leads out of it. */
function noteFiles(root: string): Array<{ file: string; changedAt: number }> {
  const found: Array<{ file: string; changedAt: number }> = [];
  function look(folder: string, depth: number): void {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (found.length >= MAX_NOTE_FILES) return;
      if (entry.name.startsWith(".")) continue;
      const file = path.join(folder, entry.name);
      if (entry.isDirectory() && depth < MAX_DEPTH) look(file, depth + 1);
      if (!(entry.isFile() && /\.md$/i.test(entry.name))) continue;
      const { mtimeMs, size } = statSync(file);
      if (size <= MAX_NOTE_BYTES) found.push({ changedAt: mtimeMs, file });
    }
  }
  look(root, 0);
  return found.sort((a, b) => b.changedAt - a.changedAt);
}

/**
 * The project's notes, the latest first, each heading by itself: one note often holds many ideas. The name is the
 * place, so a note that was only edited is still the same evidence.
 */
export function readNotes(root: string): Array<Material> {
  const materials: Array<Material> = [];
  for (const { file } of noteFiles(root)) {
    const name = path.relative(root, file);
    const content = readFileSync(file, "utf8").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
    for (const section of content.split(/^(?=#{1,6}\s)/m)) {
      const heading = /^#{1,6}\s+(.+)/.exec(section)?.[1]?.trim() ?? "";
      const text = section.replace(/^#{1,6}\s+.*/, "").trim();
      const id = `note:${name}${heading ? `#${heading}` : ""}`.slice(0, 200);
      if (!text || materials.some((material) => material.evidence.id === id)) continue;
      materials.push({
        evidence: {
          id,
          level: 1,
          since: null,
          source: EvidenceSource.NOTE,
          text: heading ? `${name}: ${heading}` : name,
          url: null
        },
        text: text.slice(0, MAX_SECTION)
      });
      if (materials.length >= MAX_NOTES) return materials;
    }
  }
  return materials;
}
