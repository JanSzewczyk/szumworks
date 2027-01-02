import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import type { Service } from "@szumworks/shared/schemas/factory";
import { type Profile, ProfileListSchema } from "@szumworks/shared/schemas/profile";
import type { GateRun, GateRunSummary, Project, ProjectInput } from "@szumworks/shared/schemas/project";
import { FolderState, ProjectStatus, StepStatus } from "@szumworks/shared/types/project";
import { asc, desc, eq } from "drizzle-orm";
import i18next from "i18next";
import { folderLabel, homeRoot } from "#catalog/home-folder";
import { defaultProfiles } from "#catalog/profiles";
import type { AppDatabase } from "#db/client";
import { hasOpenRun } from "#db/open-runs";
import { gateRuns, modules, projects, runs, settings } from "#db/schema";

const PROFILES_KEY = "technology-profiles";
const HISTORY_LIMIT = 20;

type ProjectRow = typeof projects.$inferSelect;
type RunRow = typeof gateRuns.$inferSelect;

function toRun(row: RunRow): GateRun {
  return {
    ...row,
    finishedAt: row.finishedAt?.toISOString() ?? null,
    startedAt: row.startedAt.toISOString()
  };
}

function toSummary(row: RunRow): GateRunSummary {
  const { steps, ...run } = toRun(row);
  return { ...run, failedCommand: steps.find((step) => step.status === StepStatus.FAILED)?.command ?? null };
}

function notFound(): ServiceError {
  return new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noProject"));
}

function toServiceError(error: unknown, resource: string): ServiceError {
  if ((error as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") {
    return new ServiceError(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:projectExists"), {
      cause: error
    });
  }
  return categorizeServiceError(error, resource);
}

/** Fields whose change makes the last gate result stale. */
function gateDefinition(input: ProjectInput): string {
  const { path: folder, mainBranch, prepareCommand, gateCommands, env } = input;
  const moduleGates = input.modules.map((module) => [module.path, module.gateCommands]);
  return JSON.stringify([folder, mainBranch, prepareCommand, gateCommands, env, moduleGates]);
}

export type CatalogRepository = ReturnType<typeof createCatalogRepository>;

export function createCatalogRepository({ orm }: AppDatabase, home = homedir()) {
  const root = homeRoot(home);
  function toProject(row: ProjectRow): Project {
    const { createdAt, updatedAt, ...project } = row;
    const projectModules = orm
      .select()
      .from(modules)
      .where(eq(modules.projectId, row.id))
      .orderBy(asc(modules.position))
      .all()
      .map(({ projectId, position, ...module }) => module);
    const present = existsSync(path.join(row.path, ".git"));
    return {
      ...project,
      folderState: present ? FolderState.OK : FolderState.MISSING,
      modules: projectModules,
      pathLabel: folderLabel(root, project.path)
    };
  }

  function find(id: string): Result<Project> {
    try {
      const row = orm.select().from(projects).where(eq(projects.id, id)).get();
      return row ? [null, toProject(row)] : [notFound(), null];
    } catch (error) {
      return [toServiceError(error, "Read project"), null];
    }
  }

  function write(id: string, input: ProjectInput, remoteUrl: string | null, status: Project["status"], isNew: boolean) {
    const { modules: projectModules, ...fields } = input;
    const now = new Date();
    orm.transaction((tx) => {
      if (isNew) {
        tx.insert(projects)
          .values({ ...fields, createdAt: now, id, remoteUrl, status, updatedAt: now })
          .run();
      } else {
        tx.update(projects)
          .set({ ...fields, remoteUrl, status, updatedAt: now })
          .where(eq(projects.id, id))
          .run();
        tx.delete(modules).where(eq(modules.projectId, id)).run();
      }
      tx.insert(modules)
        .values(projectModules.map((module, position) => ({ ...module, position, projectId: id })))
        .run();
    });
  }

  return {
    create(input: ProjectInput, remoteUrl: string | null): Result<Project> {
      const id = randomUUID();
      try {
        write(id, input, remoteUrl, ProjectStatus.UNCHECKED, true);
      } catch (error) {
        return [toServiceError(error, "Create project"), null];
      }
      return find(id);
    },
    find,

    /** The newest runs of a project, the latest one included. */
    history(projectId: string): Result<Array<GateRunSummary>> {
      try {
        const rows = orm
          .select()
          .from(gateRuns)
          .where(eq(gateRuns.projectId, projectId))
          .orderBy(desc(gateRuns.startedAt))
          .limit(HISTORY_LIMIT)
          .all();
        return [null, rows.map(toSummary)];
      } catch (error) {
        return [toServiceError(error, "Read gate runs"), null];
      }
    },

    latestRun(projectId: string): Result<GateRun | null> {
      try {
        const row = orm
          .select()
          .from(gateRuns)
          .where(eq(gateRuns.projectId, projectId))
          .orderBy(desc(gateRuns.startedAt))
          .limit(1)
          .get();
        return [null, row ? toRun(row) : null];
      } catch (error) {
        return [toServiceError(error, "Read gate run"), null];
      }
    },

    list(): Result<Array<Project>> {
      try {
        return [null, orm.select().from(projects).orderBy(asc(projects.name)).all().map(toProject)];
      } catch (error) {
        return [toServiceError(error, "List projects"), null];
      }
    },

    profiles(): Result<Array<Profile>> {
      try {
        const row = orm.select().from(settings).where(eq(settings.key, PROFILES_KEY)).get();
        const stored = row ? ProfileListSchema.parse(row.value) : [];
        return [
          null,
          defaultProfiles().map((profile) => {
            const saved = stored.find((item) => item.id === profile.id);
            /** The name belongs to the app, so it follows the language rather than the saved copy. */
            return saved ? { ...saved, name: profile.name } : profile;
          })
        ];
      } catch (error) {
        return [toServiceError(error, "Read profiles"), null];
      }
    },

    remove(id: string): Result<true> {
      try {
        if (hasOpenRun(orm, eq(runs.projectId, id))) {
          return [new ServiceError(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:projectHasRun")), null];
        }
        const { changes } = orm.delete(projects).where(eq(projects.id, id)).run();
        return changes > 0 ? [null, true] : [notFound(), null];
      } catch (error) {
        return [toServiceError(error, "Remove project"), null];
      }
    },

    runningRuns(): Array<GateRun> {
      return orm.select().from(gateRuns).where(eq(gateRuns.status, "running")).all().map(toRun);
    },

    saveProfile(profile: Profile): Result<Array<Profile>> {
      if (!defaultProfiles().some((item) => item.id === profile.id)) {
        return [new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noProfile")), null];
      }
      try {
        const row = orm.select().from(settings).where(eq(settings.key, PROFILES_KEY)).get();
        const stored = row ? ProfileListSchema.parse(row.value) : [];
        const value = [...stored.filter((item) => item.id !== profile.id), profile];
        const updatedAt = new Date();
        orm
          .insert(settings)
          .values({ key: PROFILES_KEY, updatedAt, value })
          .onConflictDoUpdate({ set: { updatedAt, value }, target: settings.key })
          .run();
      } catch (error) {
        return [toServiceError(error, "Save profile"), null];
      }
      return this.profiles();
    },

    /** Does nothing for a run whose project was removed while it ran. */
    saveRun(run: GateRun): void {
      const values = {
        ...run,
        finishedAt: run.finishedAt ? new Date(run.finishedAt) : null,
        startedAt: new Date(run.startedAt)
      };
      const exists = orm.select({ id: projects.id }).from(projects).where(eq(projects.id, run.projectId)).get();
      if (!exists) return;
      orm.insert(gateRuns).values(values).onConflictDoUpdate({ set: values, target: gateRuns.id }).run();
    },

    /** The switches of a project alone, so they can be changed without its whole form. */
    serve(id: string, { enabled, lines }: Service): Result<Project> {
      const [error, current] = find(id);
      if (error) return [error, null];
      const { discovery, features, maintenance } = current.lines;
      const merged = {
        discovery: { ...discovery, enabled: lines.discovery },
        features: { ...features, enabled: lines.features },
        maintenance: { ...maintenance, enabled: lines.maintenance }
      };
      try {
        orm.update(projects).set({ enabled, lines: merged, updatedAt: new Date() }).where(eq(projects.id, id)).run();
      } catch (updateError) {
        return [toServiceError(updateError, "Update project"), null];
      }
      return find(id);
    },

    /** Keeps the status when the gate was edited while it ran: the result is about the old one. */
    setGateStatus(ran: Project, status: Project["status"]): void {
      const [error, current] = find(ran.id);
      if (error || gateDefinition(current) !== gateDefinition(ran)) return;
      orm.update(projects).set({ status }).where(eq(projects.id, ran.id)).run();
    },

    update(id: string, input: ProjectInput, remoteUrl: string | null): Result<Project> {
      const [error, current] = find(id);
      if (error) return [error, null];
      const stale = gateDefinition(current) !== gateDefinition(input);
      try {
        write(id, input, remoteUrl, stale ? ProjectStatus.UNCHECKED : current.status, false);
      } catch (updateError) {
        return [toServiceError(updateError, "Update project"), null];
      }
      return find(id);
    }
  };
}
