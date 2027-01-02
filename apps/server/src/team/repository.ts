import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { Profile } from "@szumworks/shared/schemas/profile";
import type { Project } from "@szumworks/shared/schemas/project";
import {
  type Limits,
  LimitsSchema,
  type Member,
  type MemberBase,
  type MemberInput,
  type Scope,
  type Template,
  type TemplateInput
} from "@szumworks/shared/schemas/team";
import { BaseKind, BuiltinAgent, MemberRole } from "@szumworks/shared/types/team";
import { catalogFor } from "@szumworks/shared/utils/agent-catalog";
import { resolveMember, settingsProblems } from "@szumworks/shared/utils/member";
import { asc, desc, eq } from "drizzle-orm";
import i18next from "i18next";

import type { AppDatabase } from "#db/client";
import { members, memberTemplates, memberVersions, projects, settings } from "#db/schema";
import {
  BUILTIN_AGENTS,
  builtinSettings,
  CREW_KEYS,
  isBuiltin,
  laterBase,
  type Present,
  pickBuiltin
} from "#team/builtin";
import { proposeTeam } from "#team/proposal";
import { inputWith, type Snapshot } from "#team/versions";

const LIMITS_KEY = "member-defaults";

type MemberRow = typeof members.$inferSelect;

function refuse(code: ServiceErrorCode, message: string): never {
  throw new ServiceError(code, message);
}

function invalid(problems: Array<string>, who = ""): void {
  if (problems.length > 0) refuse(ServiceErrorCode.VALIDATION, `${who}${problems.join("; ")}`);
}

function overlaps(first: Scope, second: Scope): boolean {
  if (first.kind === "project" || second.kind === "project") return true;
  return first.paths.some((modulePath) => second.paths.includes(modulePath));
}

export type TeamRepository = ReturnType<typeof createTeamRepository>;

export function createTeamRepository({ orm }: AppDatabase) {
  /** Every write runs in one transaction, so a member's definition and its version never disagree. */
  function attempt<T>(resource: string, work: () => T): Result<T> {
    try {
      return [null, orm.transaction(() => work())];
    } catch (error) {
      return [error instanceof ServiceError ? error : categorizeServiceError(error, resource), null];
    }
  }

  function readLimits(): Limits {
    const row = orm.select().from(settings).where(eq(settings.key, LIMITS_KEY)).get();
    return row ? LimitsSchema.parse(row.value) : DEFAULT_LIMITS;
  }

  function templateRow(id: string) {
    return (
      orm.select().from(memberTemplates).where(eq(memberTemplates.id, id)).get() ??
      refuse(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noTemplate"))
    );
  }

  function templateSettings(id: string | null): TemplateInput | null {
    return id === null ? null : templateRow(id).settings;
  }

  function memberRow(id: string): MemberRow {
    return (
      orm.select().from(members).where(eq(members.id, id)).get() ??
      refuse(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noMember"))
    );
  }

  function resolved(row: Pick<MemberRow, "templateId" | "overrides">) {
    return resolveMember(readLimits(), templateSettings(row.templateId), row.overrides);
  }

  function versionsOf(memberId: string) {
    return orm
      .select()
      .from(memberVersions)
      .where(eq(memberVersions.memberId, memberId))
      .orderBy(desc(memberVersions.version))
      .all();
  }

  /** Called after anything a member inherits from has changed; adds a version only when the result differs. */
  function recordVersion(row: MemberRow): void {
    const snapshot = { scope: row.scope, settings: resolved(row).settings };
    const [latest] = versionsOf(row.id);
    if (latest && isDeepStrictEqual(latest.snapshot, snapshot)) return;
    orm
      .insert(memberVersions)
      .values({ createdAt: new Date(), memberId: row.id, snapshot, version: (latest?.version ?? 0) + 1 })
      .run();
  }

  /** Rejects a change of defaults or a template that would leave a member unusable. */
  function refresh(rows: Array<MemberRow>): void {
    for (const row of rows) {
      const { settings: values } = resolved(row);
      invalid(settingsProblems(values), `${values.name}: `);
      if (row.isDefault && values.role !== MemberRole.DEVELOPER) {
        orm.update(members).set({ isDefault: false }).where(eq(members.id, row.id)).run();
      }
      recordVersion(row);
    }
  }

  function isBaseMissing({ kind, ref }: MemberBase, catalog: AgentCatalog, projectId: string | null): boolean {
    if (kind !== BaseKind.AGENT && kind !== BaseKind.SKILL) return false;
    return !catalogFor(catalog, projectId).entries.some((entry) => entry.kind === kind && entry.name === ref);
  }

  function toMember(row: MemberRow, project: Project, catalog: AgentCatalog): Member {
    const { createdAt, updatedAt, ...stored } = row;
    const { settings: values, origins } = resolved(row);
    const modulePaths = new Set(project.modules.map((module) => module.path));
    return {
      ...stored,
      baseMissing: isBaseMissing(values.base, catalog, project.id),
      missingModules: row.scope.kind === "modules" ? row.scope.paths.filter((item) => !modulePaths.has(item)) : [],
      origins,
      settings: values,
      versions: versionsOf(row.id).map((item) => ({
        createdAt: item.createdAt.toISOString(),
        version: item.version
      }))
    };
  }

  function rowsOf(projectId: string): Array<MemberRow> {
    return orm.select().from(members).where(eq(members.projectId, projectId)).orderBy(asc(members.createdAt)).all();
  }

  function listTemplates(): Array<Template> {
    const uses = orm
      .select({
        memberId: members.id,
        projectId: projects.id,
        projectName: projects.name,
        templateId: members.templateId
      })
      .from(members)
      .innerJoin(projects, eq(members.projectId, projects.id))
      .all();
    return orm
      .select()
      .from(memberTemplates)
      .all()
      .map((row) => ({
        builtin: row.builtin,
        id: row.id,
        settings: row.settings,
        usedIn: uses
          .filter((use) => use.templateId === row.id)
          .map(({ memberId, projectId, projectName }) => ({ memberId, projectId, projectName }))
      }))
      .sort((a, b) => a.settings.name.localeCompare(b.settings.name));
  }

  function insertTemplate(input: TemplateInput, builtin: BuiltinAgent | null = null): string {
    invalid(settingsProblems(resolveMember(readLimits(), input, {}).settings));
    const id = randomUUID();
    const now = new Date();
    orm.insert(memberTemplates).values({ builtin, createdAt: now, id, settings: input, updatedAt: now }).run();
    return id;
  }

  /** Validates and stores a new or changed member, then keeps one default developer per module. */
  function write(id: string, project: Project, input: MemberInput, createdAt: Date): MemberRow {
    const values = resolveMember(readLimits(), templateSettings(input.templateId), input.overrides).settings;
    const modulePaths = new Set(project.modules.map((module) => module.path));
    const unknown = input.scope.kind === "modules" ? input.scope.paths.filter((item) => !modulePaths.has(item)) : [];
    invalid([
      ...settingsProblems(values),
      ...(unknown.length > 0 ? [i18next.t("errors:unknownModules", { paths: unknown.join(", ") })] : [])
    ]);
    const isDefault = input.isDefault && values.role === MemberRole.DEVELOPER;
    const row = { ...input, createdAt, id, isDefault, projectId: project.id, updatedAt: new Date() };
    orm.insert(members).values(row).onConflictDoUpdate({ set: row, target: members.id }).run();
    if (isDefault) {
      for (const other of rowsOf(project.id)) {
        if (other.id === id || !other.isDefault || !overlaps(other.scope, input.scope)) continue;
        orm.update(members).set({ isDefault: false }).where(eq(members.id, other.id)).run();
      }
    }
    recordVersion(row);
    return row;
  }

  function snapshotOf(id: string, version: number): Snapshot {
    const found = versionsOf(id).find((item) => item.version === version);
    return found?.snapshot ?? refuse(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noVersion"));
  }

  function agentNames(catalog: AgentCatalog, projectId: string | null): Set<string> {
    const { entries } = catalogFor(catalog, projectId);
    return new Set(entries.filter((entry) => entry.kind === BaseKind.AGENT).map((entry) => entry.name));
  }

  /**
   * Creates the built-in agents that are not there yet, out of the user's templates where one fits, and gives those
   * made before the plugin its agents. Writes nothing when nothing is missing.
   */
  function ensureBuiltins(catalog: AgentCatalog): void {
    const names = agentNames(catalog, null);
    const usedIds = new Set(
      orm
        .select({ id: members.templateId })
        .from(members)
        .all()
        .map(({ id }) => id)
    );
    const templates = orm
      .select()
      .from(memberTemplates)
      .orderBy(asc(memberTemplates.createdAt), asc(memberTemplates.id))
      .all();
    for (const definition of BUILTIN_AGENTS) {
      const { key } = definition;
      const keyed = templates.find(({ builtin }) => builtin === key);
      const template = keyed ?? pickBuiltin(definition, templates, usedIds);
      if (!template) {
        const created = builtinSettings(definition, names);
        if (created) insertTemplate(created, key);
        continue;
      }
      const ofTemplate = eq(memberTemplates.id, template.id);
      if (!keyed) orm.update(memberTemplates).set({ builtin: key }).where(ofTemplate).run();
      const base = laterBase(definition, template.settings, names);
      if (!base) continue;
      orm
        .update(memberTemplates)
        .set({ settings: { ...template.settings, base }, updatedAt: new Date() })
        .where(ofTemplate)
        .run();
      for (const row of orm.select().from(members).where(eq(members.templateId, template.id)).all()) recordVersion(row);
    }
  }

  function builtinTemplate(key: BuiltinAgent) {
    return orm.select().from(memberTemplates).where(eq(memberTemplates.builtin, key)).get();
  }

  function presentIn(projectId: string): Array<Present> {
    return orm
      .select({ builtin: memberTemplates.builtin, member: members })
      .from(members)
      .leftJoin(memberTemplates, eq(members.templateId, memberTemplates.id))
      .where(eq(members.projectId, projectId))
      .all()
      .map(({ builtin, member }) => ({ builtin, settings: resolved(member).settings }));
  }

  function addFromTemplate(project: Project, templateId: string, createdAt: Date): MemberRow {
    const scope = { kind: "project" as const };
    const input = { enabled: true, isDefault: false, overrides: {}, scope, templateId };
    return write(randomUUID(), project, input, createdAt);
  }

  function addSpecialist(project: Project, catalog: AgentCatalog, key: BuiltinAgent): Member {
    const template = builtinTemplate(key) ?? refuse(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noTemplate"));
    return toMember(addFromTemplate(project, template.id, new Date()), project, catalog);
  }

  return {
    /** Adds whoever is missing to prepare features. Their templates are shared by projects, like any other. */
    addCrew(project: Project, catalog: AgentCatalog): Result<Array<Member>> {
      return attempt("Add feature crew", () => {
        ensureBuiltins(catalog);
        const present = presentIn(project.id);
        const missing = CREW_KEYS.filter((key) => !present.some((member) => isBuiltin(key, member)))
          .map(builtinTemplate)
          .filter((template) => template !== undefined)
          /** Without the plugin the verifier would have no instructions. */
          .filter(
            ({ builtin, settings: { base } }) =>
              builtin !== BuiltinAgent.SPEC_VERIFIER || !base || !isBaseMissing(base, catalog, project.id)
          );
        if (missing.length === 0) refuse(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:hasCrew"));
        const now = Date.now();
        /** Distinct times keep the order: the architect comes before the one who judges the plan. */
        for (const [index, { id }] of missing.entries()) addFromTemplate(project, id, new Date(now + index));
        return rowsOf(project.id).map((row) => toMember(row, project, catalog));
      });
    },

    /** Adds the member who looks for improvements. */
    addHunter(project: Project, catalog: AgentCatalog): Result<Member> {
      return attempt("Add improvement hunter", () => {
        ensureBuiltins(catalog);
        if (presentIn(project.id).some((member) => isBuiltin(BuiltinAgent.HUNTER, member))) {
          refuse(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:hasHunter"));
        }
        return addSpecialist(project, catalog, BuiltinAgent.HUNTER);
      });
    },

    /** Adds the member who turns issues and check results into draft tasks. */
    addTriage(project: Project, catalog: AgentCatalog): Result<Member> {
      return attempt("Add triage member", () => {
        ensureBuiltins(catalog);
        const hasSpecialist = presentIn(project.id).some(
          (member) =>
            isBuiltin(BuiltinAgent.TRIAGE, member) ||
            (member.settings.role === MemberRole.SPECIALIST && !isBuiltin(BuiltinAgent.HUNTER, member))
        );
        if (hasSpecialist) {
          refuse(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:hasSpecialist"));
        }
        return addSpecialist(project, catalog, BuiltinAgent.TRIAGE);
      });
    },

    createMember(project: Project, input: MemberInput, catalog: AgentCatalog): Result<Member> {
      return attempt("Create member", () =>
        toMember(write(randomUUID(), project, input, new Date()), project, catalog)
      );
    },

    createTemplate(input: TemplateInput): Result<Array<Template>> {
      return attempt("Create template", () => {
        insertTemplate(input);
        return listTemplates();
      });
    },

    /** Run at every start. The catalog is read inside: one that cannot be read must not stop the server. */
    ensureBuiltins(catalog: () => AgentCatalog): Result<null> {
      return attempt("Create built-in agents", () => {
        ensureBuiltins(catalog());
        return null;
      });
    },

    /** Whether a member of the project may be given work meant for some roles. */
    fits(projectId: string, memberId: string, roles: ReadonlyArray<string>): boolean {
      const row = orm.select().from(members).where(eq(members.id, memberId)).get();
      return row?.projectId === projectId && roles.includes(resolved(row).settings.role);
    },

    limits(): Result<Limits> {
      return attempt("Read member defaults", readLimits);
    },

    /** The member's project, which the caller needs to check the scope against. */
    projectOf(memberId: string): Result<string> {
      return attempt("Read member", () => memberRow(memberId).projectId);
    },

    /** Fills an empty team; a team the user already has is never touched. */
    propose(project: Project, profiles: Array<Profile>, catalog: AgentCatalog): Result<Array<Member>> {
      return attempt("Propose team", () => {
        if (rowsOf(project.id).length > 0) refuse(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:teamExists"));
        const now = Date.now();
        const proposal = proposeTeam(project, profiles, listTemplates(), agentNames(catalog, project.id));
        for (const [index, proposed] of proposal.entries()) {
          const templateId =
            "id" in proposed.template ? proposed.template.id : insertTemplate(proposed.template.settings);
          const { scope, isDefault } = proposed;
          const input = { enabled: true, isDefault, overrides: {}, scope, templateId };
          /** Distinct times keep the proposal's order. */
          write(randomUUID(), project, input, new Date(now + index));
        }
        return rowsOf(project.id).map((row) => toMember(row, project, catalog));
      });
    },

    removeMember(id: string): Result<true> {
      return attempt("Remove member", () => {
        memberRow(id);
        orm.delete(members).where(eq(members.id, id)).run();
        return true as const;
      });
    },

    removeTemplate(id: string): Result<Array<Template>> {
      return attempt("Remove template", () => {
        /** The next start would bring it back. */
        if (templateRow(id).builtin !== null) {
          refuse(ServiceErrorCode.PERMISSION_DENIED, i18next.t("errors:templateBuiltin"));
        }
        if (orm.select().from(members).where(eq(members.templateId, id)).get()) {
          refuse(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:templateInUse"));
        }
        orm.delete(memberTemplates).where(eq(memberTemplates.id, id)).run();
        return listTemplates();
      });
    },

    /** Goes back to an earlier version, which becomes the newest one: history is only added to. */
    restoreVersion(id: string, version: number, project: Project, catalog: AgentCatalog): Result<Member> {
      return attempt("Restore member version", () => {
        const row = memberRow(id);
        const input = inputWith(toMember(row, project, catalog), snapshotOf(id, version));
        return toMember(write(id, project, input, row.createdAt), project, catalog);
      });
    },

    saveLimits(limits: Limits): Result<Limits> {
      return attempt("Save member defaults", () => {
        const updatedAt = new Date();
        orm
          .insert(settings)
          .values({ key: LIMITS_KEY, updatedAt, value: limits })
          .onConflictDoUpdate({ set: { updatedAt, value: limits }, target: settings.key })
          .run();
        refresh(orm.select().from(members).all());
        return limits;
      });
    },

    /** What the member worked with in one of its versions. */
    snapshot(id: string, version: number): Result<Snapshot> {
      return attempt("Read member version", () => snapshotOf(id, version));
    },

    team(project: Project, catalog: AgentCatalog): Result<Array<Member>> {
      return attempt("Read team", () => rowsOf(project.id).map((row) => toMember(row, project, catalog)));
    },

    templates(): Result<Array<Template>> {
      return attempt("List templates", listTemplates);
    },

    updateMember(id: string, project: Project, input: MemberInput, catalog: AgentCatalog): Result<Member> {
      return attempt("Update member", () =>
        toMember(write(id, project, input, memberRow(id).createdAt), project, catalog)
      );
    },

    updateTemplate(id: string, input: TemplateInput): Result<Array<Template>> {
      return attempt("Update template", () => {
        templateSettings(id);
        invalid(settingsProblems(resolveMember(readLimits(), input, {}).settings));
        orm
          .update(memberTemplates)
          .set({ settings: input, updatedAt: new Date() })
          .where(eq(memberTemplates.id, id))
          .run();
        refresh(orm.select().from(members).where(eq(members.templateId, id)).all());
        return listTemplates();
      });
    }
  };
}
