import { existsSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { FactoryLimits } from "@szumworks/shared/schemas/factory";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Member } from "@szumworks/shared/schemas/team";
import { ProjectStatus } from "@szumworks/shared/types/project";
import { TaskKind, TaskPriority, TaskState } from "@szumworks/shared/types/task";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import { eq } from "drizzle-orm";
import i18next from "i18next";
import type { AgentRunner } from "#adapters/agent-runner";
import type { CodeHost } from "#adapters/code-host";
import type { ProcessRegistry } from "#adapters/processes";
import { createTaskRepository } from "#board/repository";
import { createCatalogRepository } from "#catalog/repository";
import {
  documents,
  type evalCases,
  features,
  members as memberTable,
  modules,
  projects,
  runs,
  tasks
} from "#db/schema";
import { createDiscoveryRepository } from "#discovery/repository";
import { createEngine } from "#engine/engine";
import { createRunRepository, type RunRow } from "#engine/repository";
import type { VariantFlow } from "#evals/records";
import { createRoutineRepository } from "#foreman/repository";
import { createSpecRepository } from "#specs/repository";
import { openStorage, type Storage } from "#system/storage";

/** Looks like a repository on GitHub, which the engine asks for before it starts, and is none. */
const NOWHERE = "https://github.com/szumworks-trials/none.git";

const OPEN_LINE = { enabled: true, level: 1 as const };

export type CaseRow = typeof evalCases.$inferSelect;

export type Lab = ReturnType<typeof createLab>;

function refused(): Promise<[ServiceError, null]> {
  const message = i18next.t("errors:trialsPublishNothing");
  return Promise.resolve([new ServiceError(ServiceErrorCode.PERMISSION_DENIED, message), null]);
}

/** Nothing leaves this computer, whatever a trial comes to. */
const NO_HOST: CodeHost = {
  commitCi: refused,
  deleteBranch: () => Promise.resolve(),
  merge: refused,
  merged: refused,
  openPullRequest: refused,
  pullRequest: refused,
  push: refused
};

export type LabOptions = {
  agents: AgentRunner;
  catalog(): AgentCatalog;
  claudeDir: string;
  /** The app's own data folder, closed to every trial. */
  dataDir: string;
  hidden(): ReadonlyArray<string>;
  limits(): FactoryLimits;
  now?: (() => Date) | undefined;
  port: number;
  processes?: ProcessRegistry | undefined;
  retryDelayMs?: number | undefined;
  tickMs?: number | undefined;
};

/** `folder` is the lab's own, inside the data folder. */
export async function openLab(folder: string, options: LabOptions): Promise<Result<Lab>> {
  const [error, storage] = await openStorage(folder);
  return error ? [error, null] : [null, createLab(storage, options)];
}

/**
 * A second engine with a database, transcripts and checkouts of its own. A trial is an ordinary run in it, so every
 * guard of a run holds, and nothing of it is seen by the limits, the daily budget, the board or the statistics of
 * normal work.
 */
function createLab(storage: Storage, options: LabOptions) {
  const { limits, now = () => new Date(), processes, retryDelayMs, tickMs, ...rest } = options;
  const { database, transcriptsDir, worktreesDir } = storage;
  const { orm } = database;
  const runRepository = createRunRepository(database, now);
  const taskRepository = createTaskRepository(database, now);
  const projectRepository = createCatalogRepository(database);
  const routines = createRoutineRepository(database, { now, tasks: taskRepository });
  let team: ReadonlyArray<Member> = [];
  let flows: ReadonlyArray<VariantFlow> = [];

  const engine = createEngine({
    ...rest,
    codeHost: NO_HOST,
    factory: {
      /** Trials go one at a time anyway; what they may cost is the evaluation's budget. */
      limits: () => ({
        ...limits(),
        dailyBudgetUsd: null,
        maxReviewsPerProject: Number.MAX_SAFE_INTEGER,
        maxRuns: Number.MAX_SAFE_INTEGER,
        maxRunsPerProject: Number.MAX_SAFE_INTEGER
      })
    },
    flows: { current: (flow) => flows.find((item) => item.flow === flow)?.flowPlan ?? null },
    gh: refused,
    now,
    ...(processes ? { processes } : {}),
    projects: projectRepository,
    ...(retryDelayMs === undefined ? {} : { retryDelayMs }),
    discovery: createDiscoveryRepository(database, {
      closed: () => [],
      now,
      projects: projectRepository,
      routines,
      tasks: taskRepository
    }),
    routines,
    runs: runRepository,
    specs: createSpecRepository(database, now),
    tasks: taskRepository,
    team: { team: () => [null, [...team]] },
    ...(tickMs === undefined ? {} : { tickMs }),
    transcriptsDir,
    worktreesDir
  });

  function seedFeature(trialId: string, { feature }: CaseRow): string | null {
    if (!feature) return null;
    const parentId = `${trialId}:feature`;
    const at = now();
    orm.delete(documents).where(eq(documents.taskId, parentId)).run();
    orm.delete(features).where(eq(features.taskId, parentId)).run();
    orm.insert(features).values({ planApprovedAt: at, slug: feature.slug, specApprovedAt: at, taskId: parentId }).run();
    for (const { content, name } of feature.documents) {
      orm
        .insert(documents)
        .values({ content, createdAt: at, name, runId: trialId, stepId: null, taskId: parentId, version: 1 })
        .run();
    }
    return parentId;
  }

  return {
    close: storage.close,

    engine,

    /** Makes the lab look the way the project did when the work of the case began. */
    enter({
      evalCase,
      flows: own,
      members,
      project,
      repo,
      trialId
    }: {
      evalCase: CaseRow;
      flows: ReadonlyArray<VariantFlow>;
      members: ReadonlyArray<Member>;
      project: Project;
      repo: string;
      trialId: string;
    }): void {
      team = members;
      flows = own;
      const at = now();
      const { folderState: _, modules: parts, pathLabel: __, ...fields } = project;
      const row = {
        ...fields,
        createdAt: at,
        enabled: true,
        lines: { discovery: OPEN_LINE, features: OPEN_LINE, maintenance: OPEN_LINE },
        path: repo,
        remoteUrl: NOWHERE,
        status: ProjectStatus.READY,
        updatedAt: at
      };
      const { criteria, description, kind, line, localOnly, parts: briefs, title } = evalCase.task;
      /** A member who has left the team cannot be asked for by name; whoever is responsible takes over. */
      const named = members.find((member) => member.enabled && member.id === evalCase.task.memberId);
      orm.transaction((tx) => {
        tx.insert(projects).values(row).onConflictDoUpdate({ set: row, target: projects.id }).run();
        tx.delete(modules).where(eq(modules.projectId, project.id)).run();
        if (parts.length > 0) {
          tx.insert(modules)
            .values(parts.map((module, position) => ({ ...module, position, projectId: project.id })))
            .run();
        }
        /** Only so that the task may point at it. The team itself is never read from here. */
        if (named) {
          const { enabled, id, isDefault, overrides, scope } = named;
          const values = { enabled, isDefault, overrides, projectId: project.id, scope, updatedAt: at };
          tx.insert(memberTable)
            .values({ ...values, createdAt: at, id })
            .onConflictDoUpdate({ set: values, target: memberTable.id })
            .run();
        }
        const parentId = seedFeature(trialId, evalCase);
        tx.delete(tasks).where(eq(tasks.id, trialId)).run();
        tx.insert(tasks)
          .values({
            createdAt: at,
            criteria,
            description,
            id: trialId,
            kind: parentId === null ? TaskKind.TASK : kind,
            line,
            localOnly,
            memberId: named?.id ?? null,
            modulePaths: evalCase.modulePaths,
            parentId,
            parts: briefs,
            priority: TaskPriority.MEDIUM,
            projectId: project.id,
            state: TaskState.READY,
            title,
            updatedAt: at
          })
          .run();
      });
    },

    /** Forgets the runs of trials, with what their sessions said. */
    forget(trialIds: ReadonlyArray<string>): void {
      for (const trialId of trialIds) {
        for (const run of runRepository.ofTask(trialId)) {
          rmSync(path.join(transcriptsDir, run.id), { force: true, recursive: true });
          orm.delete(runs).where(eq(runs.id, run.id)).run();
        }
        orm.delete(tasks).where(eq(tasks.id, trialId)).run();
        orm
          .delete(features)
          .where(eq(features.taskId, `${trialId}:feature`))
          .run();
        orm
          .delete(documents)
          .where(eq(documents.taskId, `${trialId}:feature`))
          .run();
      }
    },

    /** The run of a trial that has not been scored yet. */
    openRun(trialId: string): RunRow | null {
      return runRepository.ofTask(trialId).findLast((run) => isRunOpen(run.status)) ?? null;
    },

    runs: runRepository,

    /** The team of the trial under way, which the engine needs before anything else after a restart. */
    setTeam(members: ReadonlyArray<Member>): void {
      team = members;
    },

    /** Checkouts nothing will go on in. */
    sweep(isOwn: (name: string) => boolean): void {
      for (const name of existsSync(worktreesDir) ? readdirSync(worktreesDir) : []) {
        if (isOwn(name)) rmSync(path.join(worktreesDir, name), { force: true, recursive: true });
      }
    },

    transcriptsDir,

    worktreesDir
  };
}
