import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import type { AgentCatalog, CatalogEntry } from "@szumworks/shared/schemas/agent-catalog";
import { CatalogKind, CatalogSource } from "@szumworks/shared/types/agent-catalog";
import i18next from "i18next";
import { parse as parseYaml } from "yaml";

type Root = {
  folder: string;
  source: CatalogEntry["source"];
  origin: string;
  projectId: string | null;
  /** `plugin:` for a plugin's entries. */
  prefix: string;
  /** Folder shown as the source: a marketplace for its plugins. */
  home: string;
};

export type AgentSources = {
  claudeDir: string;
  projects: Array<{ id: string; name: string; path: string }>;
};

function text(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  return Array.isArray(value) ? value.join(", ") : null;
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

/** The plugins of the marketplaces that are folders on this machine; installed copies would only repeat them. */
function pluginRoots(claudeDir: string, errors: AgentCatalog["errors"], sources: AgentCatalog["sources"]): Array<Root> {
  const registry = path.join(claudeDir, "plugins", "known_marketplaces.json");
  if (!existsSync(registry)) return [];
  let marketplaces: Array<[string, string]>;
  try {
    const known = readJson(registry) as Record<string, { source?: { source?: string; path?: string } }>;
    marketplaces = Object.entries(known).flatMap(([name, { source }]) =>
      source?.source === "directory" && source.path ? [[name, source.path]] : []
    );
  } catch (error) {
    errors.push({ file: registry, message: String(error) });
    return [];
  }

  return marketplaces.flatMap(([marketplace, folder]) => {
    const manifest = path.join(folder, ".claude-plugin", "marketplace.json");
    try {
      const { plugins = [] } = readJson(manifest) as { plugins?: Array<{ name: string; source: unknown }> };
      sources.push({ folder, origin: marketplace, plugins: plugins.map((p) => p.name), source: CatalogSource.PLUGIN });
      return plugins.flatMap(({ name, source }) =>
        typeof source === "string"
          ? [
              {
                folder: path.resolve(folder, source),
                home: folder,
                origin: marketplace,
                prefix: `${name}:`,
                projectId: null,
                source: CatalogSource.PLUGIN
              }
            ]
          : []
      );
    } catch (error) {
      errors.push({ file: manifest, message: String(error) });
      return [];
    }
  });
}

/** Agents are `agents/<name>.md`, skills `skills/<name>/SKILL.md`; symlinked ones count too. */
function definitionFiles(root: Root): Array<{ kind: CatalogEntry["kind"]; file: string; fallbackName: string }> {
  const agents = path.join(root.folder, "agents");
  const skills = path.join(root.folder, "skills");
  return [
    ...(existsSync(agents) ? readdirSync(agents) : [])
      .filter((name) => name.endsWith(".md"))
      .map((name) => ({ fallbackName: name.slice(0, -3), file: path.join(agents, name), kind: CatalogKind.AGENT })),
    ...(existsSync(skills) ? readdirSync(skills) : [])
      .map((name) => ({ fallbackName: name, file: path.join(skills, name, "SKILL.md"), kind: CatalogKind.SKILL }))
      .filter(({ file }) => existsSync(file) && statSync(file).isFile())
  ];
}

type Header = { values: Record<string, unknown>; problem: string | null };

/** `key: value` lines, which is how Claude Code still reads a header that is not valid YAML. */
function plainLines(header: string): Record<string, string> {
  return Object.fromEntries(
    header.split(/\r?\n/).flatMap((line) => {
      const match = /^([A-Za-z][\w-]*):[ \t]+(.+)$/.exec(line);
      return match?.[1] && match[2] ? [[match[1], match[2]]] : [];
    })
  );
}

/** The YAML header of an agent or a skill. */
export function readHeader(file: string): Header {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, "utf8"));
  if (!match?.[1]) return { problem: i18next.t("errors:noFrontmatter"), values: {} };
  try {
    return { problem: null, values: (parseYaml(match[1]) ?? {}) as Record<string, unknown> };
  } catch (error) {
    const [first = ""] = error instanceof Error ? error.message.split("\n") : [String(error)];
    return { problem: i18next.t("errors:invalidYaml", { reason: first }), values: plainLines(match[1]) };
  }
}

function unreadPlugins(claudeDir: string, read: Set<string>): Array<string> {
  const file = path.join(claudeDir, "plugins", "installed_plugins.json");
  if (!existsSync(file)) return [];
  try {
    const { plugins = {} } = readJson(file) as { plugins?: Record<string, unknown> };
    return Object.keys(plugins).flatMap((key) => {
      const [name = "", marketplace = ""] = key.split("@");
      return read.has(marketplace) ? [] : [name];
    });
  } catch {
    /** Without the list nothing is known to be unread; the marketplaces' own errors are already reported. */
    return [];
  }
}

export function readAgentCatalog({ claudeDir, projects }: AgentSources): AgentCatalog {
  const errors: AgentCatalog["errors"] = [];
  const sources: AgentCatalog["sources"] = [];
  const plugins = pluginRoots(claudeDir, errors, sources);
  const local: Array<Root> = [
    {
      folder: claudeDir,
      home: claudeDir,
      origin: "~/.claude",
      prefix: "",
      projectId: null,
      source: CatalogSource.USER
    },
    ...projects.map((project) => {
      const folder = path.join(project.path, ".claude");
      return {
        folder,
        home: folder,
        origin: project.name,
        prefix: "",
        projectId: project.id,
        source: CatalogSource.PROJECT
      };
    })
  ].filter((root) => existsSync(root.folder));
  sources.push(...local.map(({ source, origin, home }) => ({ folder: home, origin, plugins: [], source })));
  const roots = [...plugins, ...local];

  const entries = roots.flatMap((root) =>
    definitionFiles(root).map(({ kind, file, fallbackName }) => {
      const { values: header, problem } = readHeader(file);
      /** The file still names an agent, so it stays listed and its problem is shown. */
      if (problem) errors.push({ file, message: problem });
      return {
        description: text(header.description) ?? "",
        file,
        kind,
        model: text(header.model),
        name: `${root.prefix}${text(header.name) ?? fallbackName}`,
        origin: root.origin,
        projectId: root.projectId,
        source: root.source,
        tools: text(header.tools ?? header["allowed-tools"])
      };
    })
  );
  const marketplaces = new Set(sources.map((source) => source.origin));
  return {
    entries: entries.sort((a, b) => a.name.localeCompare(b.name)),
    errors,
    sources,
    unreadPlugins: unreadPlugins(claudeDir, marketplaces)
  };
}
