import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { type AgentCatalog, CatalogSource, catalogFor } from "@szumworks/shared/agent-catalog";
import type { Project } from "@szumworks/shared/project";
import type { ConfigVersion } from "@szumworks/shared/run";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/service-error";
import {
  BaseKind,
  effectivePermissions,
  inScope,
  type Member,
  MemberRole,
  type Permission
} from "@szumworks/shared/team";
import i18next from "i18next";
import { readHeader } from "#catalog/agents";
import { type Plugin, resolvePlugins } from "#catalog/plugins";
import { PROMPTS_DIGEST } from "#engine/prompts";

/** A member of the team, ready to work: what it is built on has been read and its plugins found. */
export type Worker = {
  id: string;
  name: string;
  role: MemberRole;
  version: number;
  description: string;
  model: Member["settings"]["model"];
  limits: { maxCostUsd: number; maxTurns: number; timeoutMinutes: number };
  permissions: Array<Permission>;
  /** Text of the agent or skill, without its header. */
  basePrompt: string;
  /** A shell command that does the work instead of a model. */
  command: string | null;
  skills: Array<string>;
  plugins: Array<Plugin>;
  /** Folders it reads besides the checkout. */
  readable: Array<string>;
};

export type Team = {
  developer: Worker;
  /** A module without a tester goes from the build straight to the gate. */
  tester: Worker | null;
  reviewer: Worker;
  plugins: Array<Plugin>;
  config: ConfigVersion;
};

export type TeamSources = {
  project: Project;
  members: Array<Member>;
  /** `null` for the whole project. */
  modulePath: string | null;
  catalog: AgentCatalog;
  claudeDir: string;
  sdk: string;
};

function invalid(message: string): ServiceError {
  return new ServiceError(ServiceErrorCode.VALIDATION, message);
}

/** The module's own member comes before one of the whole project, and the default developer before both. */
function pick(members: Array<Member>, role: MemberRole, paths: Array<string>): Member | null {
  const fitting = members.filter(
    (member) =>
      member.enabled && member.settings.role === role && paths.every((modulePath) => inScope(member.scope, modulePath))
  );
  return (
    fitting.find((member) => member.isDefault) ??
    fitting.find((member) => member.scope.kind === "modules") ??
    fitting[0] ??
    null
  );
}

function skillNames(value: unknown): Array<string> {
  const names = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  return names.map((name) => String(name).trim()).filter(Boolean);
}

/** An agent names the skills of its plugin without the plugin; a session wants them with it. */
function qualifySkill(name: string, own: string | null, plugins: Array<Plugin>): Array<string> {
  if (name.includes(":")) return plugins.some((plugin) => name.startsWith(`${plugin.name}:`)) ? [name] : [];
  const holders = plugins.filter((plugin) => existsSync(path.join(plugin.folder, "skills", name, "SKILL.md")));
  const holder = holders.find((plugin) => plugin.name === own) ?? holders[0];
  return holder ? [`${holder.name}:${name}`] : [];
}

function toWorker(member: Member, { catalog, claudeDir, project }: TeamSources): Result<Worker> {
  const { base, description, maxCostUsd, maxTurns, model, name, role, timeoutMinutes } = member.settings;
  const common = {
    basePrompt: "",
    command: null,
    description,
    id: member.id,
    limits: { maxCostUsd, maxTurns, timeoutMinutes },
    model,
    name,
    permissions: effectivePermissions(member.settings),
    plugins: [],
    readable: [],
    role,
    skills: [],
    version: member.versions[0]?.version ?? 1
  };
  if (base.kind === BaseKind.NONE) return [null, common];
  if (base.kind === BaseKind.COMMAND) return [null, { ...common, command: base.ref }];

  const entry = catalogFor(catalog, project.id).entries.find(
    (item) => item.kind === base.kind && item.name === base.ref
  );
  const pluginName = base.ref.includes(":") ? (base.ref.split(":")[0] ?? "") : null;
  const { missing, plugins } = resolvePlugins(claudeDir, pluginName === null ? [] : [pluginName]);
  if (missing.length > 0) {
    return [invalid(i18next.t("errors:pluginsMissing", { member: name, plugins: missing.join(", ") })), null];
  }
  if (!entry) return [invalid(i18next.t("errors:baseMissing", { member: name, ref: base.ref })), null];

  const own = plugins.find((plugin) => entry.source === CatalogSource.PLUGIN && plugin.name === pluginName);
  const folder = path.dirname(entry.file);
  const body = readFileSync(entry.file, "utf8")
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")
    .replaceAll("${CLAUDE_PLUGIN_ROOT}", own?.folder ?? folder)
    .replaceAll("${CLAUDE_SKILL_DIR}", folder)
    .trim();
  const isSkill = base.kind === BaseKind.SKILL;
  const skills = isSkill ? [] : skillNames(readHeader(entry.file).values.skills);
  return [
    null,
    {
      ...common,
      basePrompt: isSkill ? `Base folder of this skill: ${folder}\n\n${body}` : body,
      plugins,
      readable: [...plugins.map((plugin) => plugin.folder), ...(isSkill ? [folder] : [])],
      skills: [...new Set(skills.flatMap((skill) => qualifySkill(skill, pluginName, plugins)))]
    }
  ];
}

function configOf(workers: Array<Worker>, plugins: Array<Plugin>, sdk: string): ConfigVersion {
  return {
    members: workers.map((worker) => ({
      basePrompt: worker.command ?? worker.basePrompt,
      description: worker.description,
      limits: worker.limits,
      memberId: worker.id,
      model: worker.model,
      name: worker.name,
      permissions: worker.permissions,
      role: worker.role,
      version: worker.version
    })),
    plugins: plugins.map(({ digest, name, version }) => ({ digest, name, version })),
    prompts: PROMPTS_DIGEST,
    sdk
  };
}

/** Who works on a module now. Names what is missing, so a run never starts without it. */
export function resolveTeam(sources: TeamSources): Result<Team> {
  const { members, modulePath, project, sdk } = sources;
  const paths = modulePath === null ? project.modules.map((module) => module.path) : [modulePath];
  const developerMember = pick(members, MemberRole.DEVELOPER, paths);
  if (!developerMember) return [invalid(i18next.t("errors:noDeveloper")), null];
  const reviewerMember = pick(members, MemberRole.REVIEWER, paths);
  if (!reviewerMember) return [invalid(i18next.t("errors:noReviewer")), null];
  const testerMember = pick(members, MemberRole.TESTER, paths);

  const [developerError, developer] = toWorker(developerMember, sources);
  if (developerError) return [developerError, null];
  const [reviewerError, reviewer] = toWorker(reviewerMember, sources);
  if (reviewerError) return [reviewerError, null];
  const [testerError, tester] = testerMember ? toWorker(testerMember, sources) : [null, null];
  if (testerError) return [testerError, null];

  const workers = [developer, ...(tester ? [tester] : []), reviewer];
  const plugins = [...new Map(workers.flatMap((worker) => worker.plugins).map((item) => [item.name, item])).values()];
  return [null, { config: configOf(workers, plugins, sdk), developer, plugins, reviewer, tester }];
}
