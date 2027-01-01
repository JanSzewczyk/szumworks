import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { FlowContent } from "@szumworks/shared/schemas/flow";
import type { Project } from "@szumworks/shared/schemas/project";
import type { ConfigVersion } from "@szumworks/shared/schemas/run";
import type { Member } from "@szumworks/shared/schemas/team";
import { CatalogSource } from "@szumworks/shared/types/agent-catalog";
import { type FlowOfRun, RunFlow, RunStepKind } from "@szumworks/shared/types/flow";
import { BaseKind, MemberRole, Permission } from "@szumworks/shared/types/team";
import { catalogFor } from "@szumworks/shared/utils/agent-catalog";
import { builtInContent, flowStep, isSameContent } from "@szumworks/shared/utils/flow";
import { effectivePermissions, inScope } from "@szumworks/shared/utils/member";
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
  /** Name of the agent it is built on, without its plugin, or `null` for any other base. */
  agent: string | null;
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
  /** `null` when the user has taken the review out of the flow. */
  reviewer: Worker | null;
  plugins: Array<Plugin>;
  config: ConfigVersion;
};

/** Everyone who takes part in a run, whatever its flow. */
export type Staff = {
  workers: Array<Worker>;
  plugins: Array<Plugin>;
  config: ConfigVersion;
  /** `null` when the team has no one for the step, which is then left out. */
  workerFor(step: { kind: RunStepKind; modulePath: string | null; part: string | null }): Worker | null;
  /** Members who each have a share of a step. */
  partsOf(kind: RunStepKind): Array<string>;
};

export type TeamSources = {
  project: Project;
  members: Array<Member>;
  /** `null` for the whole project. */
  modulePath: string | null;
  catalog: AgentCatalog;
  claudeDir: string;
  sdk: string;
  /** The member the task or the routine names, or `null` for the one responsible for the modules. */
  memberId: string | null;
  /** A routine looks after the whole project, so a member of some of its modules will do when nobody has them all. */
  isRoutine?: boolean;
  /** The run's flow, which says whose work each step is. */
  flow: FlowOfRun;
};

const REPORTING = new Set<Permission>([Permission.READ, Permission.RUN_COMMANDS, Permission.ADD_CARDS]);

function invalid(message: string): ServiceError {
  return new ServiceError(ServiceErrorCode.VALIDATION, message);
}

/** Agents of the `sdd` plugin with a duty of their own, whatever role they have in the team. */
function isBuiltOn(member: Member, agent: string): boolean {
  return member.settings.base.ref.split(":").at(-1) === agent;
}

const PLAN_REVIEWER = "plan-reviewer";
const SPEC_VERIFIER = "spec-verifier";

/** The module's own member comes before one of the whole project, and the default developer before both. */
function pick(members: Array<Member>, role: MemberRole, paths: Array<string>): Member | null {
  const fitting = members.filter(
    (member) =>
      member.enabled &&
      member.settings.role === role &&
      !isBuiltOn(member, PLAN_REVIEWER) &&
      !isBuiltOn(member, SPEC_VERIFIER) &&
      paths.every((modulePath) => inScope(member.scope, modulePath))
  );
  return (
    fitting.find((member) => member.isDefault) ??
    fitting.find((member) => member.scope.kind === "modules") ??
    fitting[0] ??
    null
  );
}

/** Who does the work: the member that was named, and no one else in its place, or the one the team's roles give. */
function choose(
  { isRoutine = false, members, memberId }: TeamSources,
  roles: ReadonlyArray<MemberRole>,
  paths: Array<string>
): Result<Member | null> {
  if (memberId === null) {
    const found = roles.map((role) => pick(members, role, paths)).find((member) => member !== null);
    if (found || !isRoutine) return [null, found ?? null];
    return [null, roles.map((role) => pick(members, role, [])).find((member) => member !== null) ?? null];
  }
  const named = members.find((member) => member.id === memberId);
  const fits = named?.enabled && roles.includes(named.settings.role);
  const covers = isRoutine || paths.every((modulePath) => named && inScope(named.scope, modulePath));
  return named && fits && covers
    ? [null, named]
    : [invalid(i18next.t("errors:namedMemberCannot", { member: named?.settings.name ?? memberId })), null];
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
    agent: base.kind === BaseKind.AGENT ? (base.ref.split(":").at(-1) ?? null) : null,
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

/** Gives a member one more skill for the time of a routine. */
function withSkill(worker: Worker, skill: string, claudeDir: string): Result<Worker> {
  const [pluginName = "", name = ""] = skill.split(":");
  const { missing, plugins } = resolvePlugins(claudeDir, [pluginName]);
  if (missing.length > 0) {
    return [invalid(i18next.t("errors:pluginsMissing", { member: worker.name, plugins: missing.join(", ") })), null];
  }
  const folder = plugins.find((plugin) => plugin.name === pluginName)?.folder ?? "";
  if (!existsSync(path.join(folder, "skills", name, "SKILL.md"))) {
    return [invalid(i18next.t("errors:baseMissing", { member: worker.name, ref: skill })), null];
  }
  return [
    null,
    {
      ...worker,
      plugins: uniquePlugins([...worker.plugins, ...plugins]),
      readable: [...new Set([...worker.readable, ...plugins.map((plugin) => plugin.folder)])],
      skills: [...new Set([...worker.skills, skill])]
    }
  ];
}

function uniquePlugins(plugins: ReadonlyArray<Plugin>): Array<Plugin> {
  return [...new Map(plugins.map((plugin) => [plugin.name, plugin])).values()];
}

/** Of a routine the server does by itself. */
export function emptyConfig(sdk: string): ConfigVersion {
  return configOf([], [], { flows: [], sdk });
}

type NamedFlow = FlowContent & { flow: RunFlow };

/** Only what the user has changed, so that configurations from before flows could be edited stay the same ones. */
function editedFlows(flows: ReadonlyArray<FlowOfRun>): Array<NamedFlow> {
  return flows.flatMap(({ flow, flowPlan }) => {
    if (!flowPlan || isSameContent(flowPlan, builtInContent(flow))) return [];
    const { maxFixRounds, steps } = flowPlan;
    return [{ flow, maxFixRounds, steps }];
  });
}

function configOf(
  workers: Array<Worker>,
  plugins: Array<Plugin>,
  { flows, sdk }: { flows: ReadonlyArray<FlowOfRun>; sdk: string }
): ConfigVersion {
  const edited = editedFlows(flows);
  return {
    ...(edited.length > 0 ? { flows: edited } : {}),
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

/**
 * The whole team as it is set up now, whatever a run would need of it: what two moments are compared by. A member
 * whose base cannot be read is there without one, so that losing it counts as a change.
 */
export function teamConfig({
  flows,
  ...rest
}: Omit<TeamSources, "flow" | "memberId" | "modulePath"> & { flows: ReadonlyArray<FlowOfRun> }): ConfigVersion {
  const sources = { ...rest, flow: { flow: RunFlow.TASK } };
  const workers = sources.members
    .filter((member) => member.enabled)
    .map((member) => {
      const [error, worker] = toWorker(member, { ...sources, memberId: null, modulePath: null });
      if (!error) return worker;
      const bare = { ...member, settings: { ...member.settings, base: { kind: BaseKind.NONE, ref: "" } } };
      const [, known] = toWorker(bare, { ...sources, memberId: null, modulePath: null });
      return known;
    })
    .filter((worker) => worker !== null);
  const plugins = uniquePlugins(workers.flatMap((worker) => worker.plugins));
  return configOf(workers, plugins, { flows, sdk: sources.sdk });
}

/**
 * Who works on a module now. Names what is missing, so a run never starts without it. `skill` is the one a routine
 * gives its developer.
 */
export function resolveTeam(sources: TeamSources, skill?: string): Result<Team> {
  const { flow, members, modulePath, project, sdk } = sources;
  const paths = modulePath === null ? project.modules.map((module) => module.path) : [modulePath];
  const [developerChoiceError, developerMember] = choose(sources, [MemberRole.DEVELOPER], paths);
  if (developerChoiceError) return [developerChoiceError, null];
  if (!developerMember) return [invalid(i18next.t("errors:noDeveloper")), null];
  function optional(member: Member | null): Result<Worker | null> {
    return member ? toWorker(member, sources) : [null, null];
  }
  const reviewRole = flowStep(flow, RunStepKind.REVIEW)?.role ?? null;
  const reviewerMember =
    reviewRole === null
      ? null
      : (pick(members, reviewRole, paths) ?? (sources.isRoutine ? pick(members, reviewRole, []) : null));
  if (reviewRole !== null && !reviewerMember) return [invalid(i18next.t("errors:noReviewer")), null];
  const testRole = flowStep(flow, RunStepKind.TESTS)?.role ?? null;
  const testerMember = testRole === null ? null : pick(members, testRole, paths);

  const [developerError, known] = toWorker(developerMember, sources);
  if (developerError) return [developerError, null];
  const [skillError, developer] =
    skill && known.command === null ? withSkill(known, skill, sources.claudeDir) : [null, known];
  if (skillError) return [skillError, null];
  const [reviewerError, reviewer] = optional(reviewerMember);
  if (reviewerError) return [reviewerError, null];
  const [testerError, tester] = optional(testerMember);
  if (testerError) return [testerError, null];

  const workers = [
    ...new Map([developer, tester, reviewer].flatMap((item) => (item ? [[item.id, item]] : []))).values()
  ];
  const plugins = uniquePlugins(workers.flatMap((worker) => worker.plugins));
  return [null, { config: configOf(workers, plugins, { flows: [flow], sdk }), developer, plugins, reviewer, tester }];
}

/** The same in the shape every flow has. */
export function staffOfTeam({ config, developer, plugins, reviewer, tester }: Team): Staff {
  return {
    config,
    partsOf: () => [],
    plugins,
    workerFor({ kind }) {
      if (kind === RunStepKind.TESTS) return tester;
      return kind === RunStepKind.REVIEW ? reviewer : developer;
    },
    workers: [developer, ...(tester ? [tester] : []), ...(reviewer ? [reviewer] : [])]
  };
}

/** Reads each member once, however many modules it has. */
function hiring(sources: TeamSources) {
  const hired = new Map<string, Worker>();
  return {
    hire(member: Member | null): Worker | null {
      if (!member) return null;
      const known = hired.get(member.id);
      if (known) return known;
      const [error, worker] = toWorker(member, sources);
      if (error) throw error;
      hired.set(member.id, worker);
      return worker;
    },
    staff(values: Pick<Staff, "partsOf" | "workerFor">): Staff {
      const workers = [...hired.values()];
      const plugins = uniquePlugins(workers.flatMap((worker) => worker.plugins));
      return {
        ...values,
        config: configOf(workers, plugins, { flows: [sources.flow], sdk: sources.sdk }),
        plugins,
        workers
      };
    }
  };
}

function attempt<T>(work: () => T): Result<T> {
  try {
    return [null, work()];
  } catch (error) {
    if (error instanceof ServiceError) return [error, null];
    throw error;
  }
}

function needed<T>(value: T | null, message: string): T {
  if (value === null) throw invalid(message);
  return value;
}

/**
 * Who works on a change in several modules: a developer and a tester for each, every reviewer responsible for one of
 * them, and one verifier and one QA for the whole. A member the task names does the modules in its scope.
 */
export function resolveModulesStaff(sources: TeamSources, modulePaths: ReadonlyArray<string>): Result<Staff> {
  return attempt(() => {
    const { memberId, members } = sources;
    const { hire, staff } = hiring(sources);
    /** `null` for a step the user has taken out. */
    function roleOf(kind: RunStepKind): MemberRole | null {
      return flowStep(sources.flow, kind)?.role ?? null;
    }
    const [testRole, reviewRole, verifyRole] = [RunStepKind.TESTS, RunStepKind.REVIEW, RunStepKind.VERIFY].map(roleOf);
    const named = memberId === null ? null : (members.find((member) => member.id === memberId) ?? null);
    const covered = modulePaths.filter((path) => named && inScope(named.scope, path));
    if (memberId !== null && !(named?.enabled && named.settings.role === MemberRole.DEVELOPER && covered.length > 0)) {
      throw invalid(i18next.t("errors:namedMemberCannot", { member: named?.settings.name ?? memberId }));
    }
    const developers = new Map<string, Worker>();
    const testers = new Map<string, Worker | null>();
    const reviewers = new Map<string, Worker>();
    for (const path of modulePaths) {
      const developer = covered.includes(path) ? named : pick(members, MemberRole.DEVELOPER, [path]);
      if (!developer) throw invalid(i18next.t("errors:noDeveloperFor", { path }));
      developers.set(path, needed(hire(developer), path));
      testers.set(path, testRole ? hire(pick(members, testRole, [path])) : null);
      if (!reviewRole) continue;
      const reviewer = pick(members, reviewRole, [path]);
      if (!reviewer) throw invalid(i18next.t("errors:noReviewerFor", { path }));
      reviewers.set(reviewer.id, needed(hire(reviewer), path));
    }
    const all = [...modulePaths];
    /** The role the flow came with has an agent made for it; any other role sends whoever it has. */
    const verifier =
      verifyRole === MemberRole.REVIEWER
        ? hire(
            members.find(
              (member) => member.enabled && member.settings.role === verifyRole && isBuiltOn(member, SPEC_VERIFIER)
            ) ?? null
          )
        : verifyRole
          ? hire(pick(members, verifyRole, all) ?? pick(members, verifyRole, []))
          : null;
    const hasQa = roleOf(RunStepKind.QA) !== null;
    const qa = hasQa ? hire(pick(members, MemberRole.QA, all) ?? pick(members, MemberRole.QA, [])) : null;
    return staff({
      partsOf: (kind) => (kind === RunStepKind.REVIEW ? [...reviewers.keys()] : []),
      workerFor({ kind, modulePath, part }) {
        switch (kind) {
          case RunStepKind.TESTS:
            return testers.get(modulePath ?? "") ?? null;
          case RunStepKind.REVIEW:
            return reviewers.get(part ?? "") ?? null;
          case RunStepKind.VERIFY:
            return verifier;
          case RunStepKind.QA:
            return qa;
          default:
            return developers.get(modulePath ?? "") ?? null;
        }
      }
    });
  });
}

/**
 * Who prepares a feature: an architect, another one who judges the plan, and everyone who does research. They read
 * and write documents, so none of them may be a plain command.
 */
export function resolveFeatureStaff(sources: TeamSources): Result<Staff> {
  return attempt(() => {
    const { hire, staff } = hiring(sources);
    const enabled = sources.members.filter((member) => member.enabled);
    const planner = needed(hire(pick(enabled, MemberRole.ARCHITECT, [])), i18next.t("errors:noArchitect"));
    const criticRole = flowStep(sources.flow, RunStepKind.PLAN_REVIEW)?.role ?? null;
    const critics = enabled.filter((member) => member.settings.role === criticRole && member.id !== planner.id);
    const critic = hire(critics.find((member) => isBuiltOn(member, PLAN_REVIEWER)) ?? critics[0] ?? null);
    const hasResearch = flowStep(sources.flow, RunStepKind.RESEARCH) !== undefined;
    const researchers = new Map(
      enabled
        .filter((member) => hasResearch && member.settings.role === MemberRole.RESEARCHER)
        .map((member) => [member.id, needed(hire(member), member.id)])
    );
    for (const worker of [planner, critic, ...researchers.values()]) {
      if (worker?.command != null) throw invalid(i18next.t("errors:routineNeedsModel", { member: worker.name }));
    }
    return staff({
      partsOf: (kind) => (kind === RunStepKind.RESEARCH ? [...researchers.keys()] : []),
      workerFor({ kind, part }) {
        if (kind === RunStepKind.RESEARCH) return researchers.get(part ?? "") ?? null;
        return kind === RunStepKind.PLAN_REVIEW ? critic : planner;
      }
    });
  });
}

export type Reporter = {
  worker: Worker;
  plugins: Array<Plugin>;
  config: ConfigVersion;
  /** Skills it would have been given if they were installed. */
  missing: Array<string>;
};

/** The one member who looks into something and reports. It never has more than reading and running commands. */
export function resolveReporter(
  sources: TeamSources,
  roles: ReadonlyArray<MemberRole>,
  { optional = [], skill }: { skill?: string | undefined; optional?: ReadonlyArray<string> } = {}
): Result<Reporter> {
  const paths = sources.project.modules.map((module) => module.path);
  const [choiceError, member] = choose({ ...sources, isRoutine: true }, roles, paths);
  if (choiceError) return [choiceError, null];
  if (!member) return [invalid(i18next.t("errors:noRoutineMember")), null];
  const [workerError, known] = toWorker(member, sources);
  if (workerError) return [workerError, null];
  if (known.command !== null) return [invalid(i18next.t("errors:routineNeedsModel", { member: known.name })), null];
  const [skillError, skilled] = skill ? withSkill(known, skill, sources.claudeDir) : [null, known];
  if (skillError) return [skillError, null];
  const missing: Array<string> = [];
  const equipped = optional.reduce((current, name) => {
    const [, next] = withSkill(current, name, sources.claudeDir);
    if (!next) missing.push(name);
    return next ?? current;
  }, skilled);
  const worker = { ...equipped, permissions: equipped.permissions.filter((item) => REPORTING.has(item)) };
  return [
    null,
    {
      config: configOf([worker], worker.plugins, { flows: [], sdk: sources.sdk }),
      missing,
      plugins: worker.plugins,
      worker
    }
  ];
}
