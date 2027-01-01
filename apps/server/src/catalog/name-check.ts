import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { AgentCatalog, NameFinding } from "@szumworks/shared/schemas/agent-catalog";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Member } from "@szumworks/shared/schemas/team";
import { NameKind } from "@szumworks/shared/types/agent-catalog";
import { catalogFor, suggestNames } from "@szumworks/shared/utils/agent-catalog";
import i18next from "i18next";
import { parse as parseYaml } from "yaml";

const CAPABILITIES = "specs/capabilities.yml";
const SETTINGS = [".claude/settings.json", ".claude/settings.local.json"];
const REFERENCE = /^(agent|skill):(.+)$/;

/** Ship with Claude Code, so no source on disk defines them. */
const BUILT_IN = new Set(["general-purpose", "claude", "Explore", "Plan", "statusline-setup"]);

type Reference = { key: string; kind: "agent" | "skill"; name: string };

/** Every `agent:` and `skill:` value in the file, with the key that holds it. */
function references(value: unknown, key: string): Array<Reference> {
  if (typeof value === "string") {
    const [, kind, name] = REFERENCE.exec(value.trim()) ?? [];
    return kind && name ? [{ key, kind: kind as Reference["kind"], name }] : [];
  }
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([child, item]) =>
    references(item, Array.isArray(value) ? key : key ? `${key}.${child}` : child)
  );
}

/** A name this machine cannot look up is not reported as wrong. */
function checkable(name: string, catalog: AgentCatalog): boolean {
  const [prefix, bare] = name.split(":");
  return bare === undefined ? !BUILT_IN.has(name) : !catalog.unreadPlugins.includes(prefix ?? "");
}

function read(project: Project, file: string): unknown {
  const target = path.join(project.path, file);
  if (!existsSync(target)) return null;
  try {
    return parseYaml(readFileSync(target, "utf8"));
  } catch {
    /** A broken file is the project's own concern, and its gate or Claude Code will say so. */
    return null;
  }
}

/** Names the project's files and its team members use that no source defines any more. */
export function checkNames(project: Project, members: Array<Member>, catalog: AgentCatalog): Array<NameFinding> {
  const { entries } = catalogFor(catalog, project.id);
  const known = new Set(entries.map((entry) => `${entry.kind}:${entry.name}`));
  const base = { projectId: project.id, projectName: project.name };

  const fromFiles = references(read(project, CAPABILITIES), "")
    .filter(({ kind, name }) => !known.has(`${kind}:${name}`) && checkable(name, catalog))
    .map(({ key, kind, name }) => ({
      ...base,
      kind,
      name,
      place: `${CAPABILITIES}: ${key}`,
      suggestions: suggestNames(name, kind, entries)
    }));

  const plugins = SETTINGS.flatMap((file) => {
    const { enabledPlugins } = (read(project, file) ?? {}) as { enabledPlugins?: Record<string, unknown> };
    return Object.entries(enabledPlugins ?? {}).flatMap(([name, enabled]) => {
      const [plugin = "", marketplace = ""] = name.split("@");
      const source = catalog.sources.find((item) => item.origin === marketplace);
      return enabled === true && source && !source.plugins.includes(plugin)
        ? [{ ...base, kind: NameKind.PLUGIN, name, place: file, suggestions: [] }]
        : [];
    });
  });

  const fromTeam = members
    .filter((member) => member.baseMissing)
    .map(({ settings }) => {
      const kind = settings.base.kind === "skill" ? NameKind.SKILL : NameKind.AGENT;
      return {
        ...base,
        kind,
        name: settings.base.ref,
        place: i18next.t("checks:names.teamPlace", { member: settings.name }),
        suggestions: suggestNames(settings.base.ref, kind, entries)
      };
    });

  return [...fromFiles, ...plugins, ...fromTeam];
}
