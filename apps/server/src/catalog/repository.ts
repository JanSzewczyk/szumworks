import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";

import {
  categorizeServiceError,
  FolderState,
  type GateRun,
  type Profile,
  ProfileListSchema,
  type Project,
  type ProjectInput,
  ProjectStatus,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared";
import { asc, desc, eq } from "drizzle-orm";

import type { AppDatabase } from "../db/client.ts";
import { gateRuns, modules, projects, settings } from "../db/schema.ts";
import { DEFAULT_PROFILES } from "./profiles.ts";

const PROFILES_KEY = "technology-profiles";

type ProjectRow = typeof projects.$inferSelect;
type RunRow = typeof gateRuns.$inferSelect;

function toRun(row: RunRow): GateRun {
  return {
    ...row,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null
  };
}

function notFound(): ServiceError {
  return new ServiceError(ServiceErrorCode.NOT_FOUND, "Nie ma takiego projektu");
}

function toServiceError(error: unknown, resource: string): ServiceError {
  if ((error as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") {
    return new ServiceError(ServiceErrorCode.ALREADY_EXISTS, "Projekt z tym folderem już jest dodany", {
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

export function createCatalogRepository({ orm }: AppDatabase) {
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
    return { ...project, modules: projectModules, folderState: present ? FolderState.OK : FolderState.MISSING };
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
          .values({ ...fields, id, remoteUrl, status, createdAt: now, updatedAt: now })
          .run();
      } else {
        tx.update(projects)
          .set({ ...fields, remoteUrl, status, updatedAt: now })
          .where(eq(projects.id, id))
          .run();
        tx.delete(modules).where(eq(modules.projectId, id)).run();
      }
      tx.insert(modules)
        .values(projectModules.map((module, position) => ({ ...module, projectId: id, position })))
        .run();
    });
  }

  return {
    find,

    list(): Result<Array<Project>> {
      try {
        return [null, orm.select().from(projects).orderBy(asc(projects.name)).all().map(toProject)];
      } catch (error) {
        return [toServiceError(error, "List projects"), null];
      }
    },

    create(input: ProjectInput, remoteUrl: string | null): Result<Project> {
      const id = randomUUID();
      try {
        write(id, input, remoteUrl, ProjectStatus.UNCHECKED, true);
      } catch (error) {
        return [toServiceError(error, "Create project"), null];
      }
      return find(id);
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
    },

    remove(id: string): Result<true> {
      try {
        const { changes } = orm.delete(projects).where(eq(projects.id, id)).run();
        return changes > 0 ? [null, true] : [notFound(), null];
      } catch (error) {
        return [toServiceError(error, "Remove project"), null];
      }
    },

    /** Keeps the status when the gate was edited while it ran: the result is about the old one. */
    setGateStatus(ran: Project, status: Project["status"]): void {
      const [error, current] = find(ran.id);
      if (error || gateDefinition(current) !== gateDefinition(ran)) return;
      orm.update(projects).set({ status }).where(eq(projects.id, ran.id)).run();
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

    runningRuns(): Array<GateRun> {
      return orm.select().from(gateRuns).where(eq(gateRuns.status, "running")).all().map(toRun);
    },

    /** Does nothing for a run whose project was removed while it ran. */
    saveRun(run: GateRun): void {
      const values = {
        ...run,
        startedAt: new Date(run.startedAt),
        finishedAt: run.finishedAt ? new Date(run.finishedAt) : null
      };
      const exists = orm.select({ id: projects.id }).from(projects).where(eq(projects.id, run.projectId)).get();
      if (!exists) return;
      orm.insert(gateRuns).values(values).onConflictDoUpdate({ target: gateRuns.id, set: values }).run();
    },

    profiles(): Result<Array<Profile>> {
      try {
        const row = orm.select().from(settings).where(eq(settings.key, PROFILES_KEY)).get();
        const stored = row ? ProfileListSchema.parse(row.value) : [];
        return [null, DEFAULT_PROFILES.map((profile) => stored.find((item) => item.id === profile.id) ?? profile)];
      } catch (error) {
        return [toServiceError(error, "Read profiles"), null];
      }
    },

    saveProfile(profile: Profile): Result<Array<Profile>> {
      if (!DEFAULT_PROFILES.some((item) => item.id === profile.id)) {
        return [new ServiceError(ServiceErrorCode.NOT_FOUND, "Nie ma takiego profilu"), null];
      }
      try {
        const row = orm.select().from(settings).where(eq(settings.key, PROFILES_KEY)).get();
        const stored = row ? ProfileListSchema.parse(row.value) : [];
        const value = [...stored.filter((item) => item.id !== profile.id), profile];
        const updatedAt = new Date();
        orm
          .insert(settings)
          .values({ key: PROFILES_KEY, value, updatedAt })
          .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt } })
          .run();
      } catch (error) {
        return [toServiceError(error, "Save profile"), null];
      }
      return this.profiles();
    }
  };
}
