import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

export type Plugin = {
  name: string;
  folder: string;
  version: string;
  /** Of what a session can read from it, so an edit without a new version still counts as a change. */
  digest: string;
};

const Marketplaces = z.record(
  z.string(),
  z.object({ installLocation: z.string().optional(), source: z.object({ path: z.string().optional() }).optional() })
);
const Marketplace = z.object({ plugins: z.array(z.object({ name: z.string(), source: z.unknown() })) });
const Manifest = z.object({
  dependencies: z.array(z.union([z.string(), z.object({ name: z.string() })])).optional(),
  version: z.string().optional()
});

function readJson<T>(file: string, schema: z.ZodType<T>): T | null {
  try {
    return schema.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return null;
  }
}

/** Folder of every plugin of the known marketplaces that is on this machine. */
function pluginFolders(claudeDir: string): Map<string, string> {
  const known = readJson(path.join(claudeDir, "plugins", "known_marketplaces.json"), Marketplaces) ?? {};
  const folders = new Map<string, string>();
  for (const { installLocation, source } of Object.values(known)) {
    const root = source?.path ?? installLocation;
    if (!root) continue;
    const marketplace = readJson(path.join(root, ".claude-plugin", "marketplace.json"), Marketplace);
    for (const plugin of marketplace?.plugins ?? []) {
      if (typeof plugin.source !== "string" || folders.has(plugin.name)) continue;
      const folder = path.resolve(root, plugin.source);
      if (existsSync(folder)) folders.set(plugin.name, folder);
    }
  }
  return folders;
}

function digestOf(folder: string): string {
  const hash = createHash("sha256");
  const files = ["agents", "commands", "hooks", "references", "scripts", "skills"].flatMap((name) => {
    const root = path.join(folder, name);
    return existsSync(root)
      ? readdirSync(root, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => path.join(entry.parentPath, entry.name))
      : [];
  });
  for (const file of files.sort((a, b) => a.localeCompare(b)))
    hash.update(path.relative(folder, file)).update("\0").update(readFileSync(file));
  return hash.digest("hex").slice(0, 16);
}

/**
 * The named plugins with everything they depend on. Claude Code resolves no dependency of a plugin given by its
 * folder: it drops a plugin whose dependency was not given too, and a folder that does not exist, without failing.
 */
export function resolvePlugins(
  claudeDir: string,
  names: ReadonlyArray<string>
): { plugins: Array<Plugin>; missing: Array<string> } {
  const folders = pluginFolders(claudeDir);
  const found = new Map<string, Plugin>();
  const missing = new Set<string>();
  const waiting = [...names];
  for (let name = waiting.pop(); name !== undefined; name = waiting.pop()) {
    if (found.has(name) || missing.has(name)) continue;
    const folder = folders.get(name);
    if (!folder) {
      missing.add(name);
      continue;
    }
    const manifest = readJson(path.join(folder, ".claude-plugin", "plugin.json"), Manifest);
    found.set(name, { digest: digestOf(folder), folder, name, version: manifest?.version ?? "" });
    /** `name@marketplace` is one of the written forms. */
    for (const item of manifest?.dependencies ?? []) {
      waiting.push((typeof item === "string" ? item : item.name).split("@")[0] ?? "");
    }
  }
  return {
    missing: [...missing].sort((a, b) => a.localeCompare(b)),
    plugins: [...found.values()].sort((a, b) => a.name.localeCompare(b.name))
  };
}
