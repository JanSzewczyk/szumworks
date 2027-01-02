import { categorizeServiceError, type Result } from "@szumworks/shared/lib/service-error";
import type { ActivityOverview, ProjectActivity, ProjectEvent } from "@szumworks/shared/schemas/activity";
import type { Project } from "@szumworks/shared/schemas/project";
import { ProjectEventKind } from "@szumworks/shared/types/activity";
import { CheckKind, CheckOutcome } from "@szumworks/shared/types/check";
import { FolderState, GateStatus, StepStatus } from "@szumworks/shared/types/project";
import { and, desc, eq, gte } from "drizzle-orm";

import { git, resolveBranch } from "#catalog/git";
import type { CatalogRepository } from "#catalog/repository";
import type { AppDatabase } from "#db/client";
import { checkRuns, checks, gateRuns, tasks } from "#db/schema";

const WEEKS = 13;
const EVENTS = 5;

/** Mondays at local midnight, oldest first. Stepped by date, so a clock change moves no edge. */
export function weekStarts(now: Date): Array<Date> {
  const monday = now.getDate() - ((now.getDay() + 6) % 7);
  return Array.from(
    { length: WEEKS },
    (_, index) => new Date(now.getFullYear(), now.getMonth(), monday - 7 * (WEEKS - 1 - index))
  );
}

function perWeek(weeks: ReadonlyArray<Date>, times: ReadonlyArray<Date>): Array<number> {
  const counts = weeks.map(() => 0);
  for (const time of times) {
    const week = weeks.findLastIndex((start) => start <= time);
    if (week >= 0) counts[week] = (counts[week] ?? 0) + 1;
  }
  return counts;
}

/** The newest of each key, from rows given newest first. */
function newestOfEach<T>(rows: ReadonlyArray<T>, key: (row: T) => string): Array<T> {
  const seen = new Map<string, T>();
  for (const row of rows) {
    if (!seen.has(key(row))) seen.set(key(row), row);
  }
  return [...seen.values()];
}

export type Activity = ReturnType<typeof createActivity>;

export function createActivity(options: { database: AppDatabase; repository: CatalogRepository; now?(): Date }) {
  const { database, repository, now = () => new Date() } = options;
  const { orm } = database;

  /** A folder or branch that cannot be read gives no commits, never a failed list. */
  async function commitsOf(project: Project, weeks: ReadonlyArray<Date>) {
    const unread = { counts: null, events: [] };
    if (project.folderState !== FolderState.OK) return unread;
    const [branchError, revision] = await resolveBranch(project.path, project.mainBranch);
    if (branchError) return unread;
    const since = `--since=${weeks[0]?.toISOString()}`;
    const [[countError, times], [latestError, latest]] = await Promise.all([
      git(project.path, ["log", since, "--format=%cI", revision.commit, "--"]),
      /** Without `--since`, so a quiet project still has a last commit. */
      git(project.path, ["log", `-${EVENTS}`, "--format=%cI%x00%h%x00%s", revision.commit, "--"])
    ]);
    if (countError || latestError) return unread;
    const events = latest
      .split("\n")
      .filter(Boolean)
      .map((line): ProjectEvent => {
        const [time = "", commit = "", subject = ""] = line.split("\0");
        return { at: new Date(time).toISOString(), commit, kind: ProjectEventKind.COMMIT, subject };
      });
    const dates = times
      .split("\n")
      .filter(Boolean)
      .map((time) => new Date(time));
    return { counts: perWeek(weeks, dates), events };
  }

  function gatesOf(projectId: string) {
    /** One more than shown: the newest may still run. */
    const rows = orm
      .select()
      .from(gateRuns)
      .where(eq(gateRuns.projectId, projectId))
      .orderBy(desc(gateRuns.startedAt))
      .limit(EVENTS + 1)
      .all();
    const running = rows.find((row) => row.status === GateStatus.RUNNING);
    const events = rows
      .filter((row) => row !== running)
      .map(
        (row): ProjectEvent => ({
          at: (row.finishedAt ?? row.startedAt).toISOString(),
          failedCommand: row.steps.find((step) => step.status === StepStatus.FAILED)?.command ?? null,
          kind: ProjectEventKind.GATE,
          status: row.status
        })
      );
    return { events, startedAt: running?.startedAt.toISOString() ?? null };
  }

  function tasksOf(projectId: string, weeks: ReadonlyArray<Date>) {
    const created = orm
      .select({ createdAt: tasks.createdAt })
      .from(tasks)
      .where(and(eq(tasks.projectId, projectId), gte(tasks.createdAt, weeks[0] ?? new Date(0))))
      .all();
    const events = orm
      .select({ createdAt: tasks.createdAt, id: tasks.id, title: tasks.title })
      .from(tasks)
      .where(eq(tasks.projectId, projectId))
      .orderBy(desc(tasks.createdAt))
      .limit(EVENTS)
      .all()
      .map(
        ({ createdAt, id, title }): ProjectEvent => ({
          at: createdAt.toISOString(),
          kind: ProjectEventKind.TASK,
          taskId: id,
          title
        })
      );
    return {
      counts: perWeek(
        weeks,
        created.map((task) => task.createdAt)
      ),
      events
    };
  }

  function checksOf(projectId: string, weeks: ReadonlyArray<Date>) {
    const rows = orm
      .select()
      .from(checkRuns)
      .where(and(eq(checkRuns.projectId, projectId), gte(checkRuns.at, weeks[0] ?? new Date(0))))
      .orderBy(desc(checkRuns.at))
      .all();
    const days = newestOfEach(rows, (row) => `${row.kind}:${row.at.toDateString()}`);
    const last = orm.select().from(checks).where(eq(checks.projectId, projectId)).all();
    /** A check that found nothing is not news, and a gate that ran is told by its own run. */
    const news = rows.filter(
      (row) => row.outcome !== CheckOutcome.OK && (row.kind !== CheckKind.GATE || row.outcome === CheckOutcome.UNKNOWN)
    );
    const events = newestOfEach(news, (row) => `${row.kind}:${row.outcome}:${row.at.toDateString()}`)
      .slice(0, EVENTS)
      .map((row): ProjectEvent => {
        const check = last.find((item) => item.kind === row.kind);
        return {
          at: row.at.toISOString(),
          checkKind: row.kind,
          kind: ProjectEventKind.CHECK,
          message: check?.lastRunAt?.getTime() === row.at.getTime() ? check.message : "",
          outcome: row.outcome
        };
      });
    return {
      counts: perWeek(
        weeks,
        days.map((row) => row.at)
      ),
      events
    };
  }

  async function activityOf(project: Project, weeks: ReadonlyArray<Date>): Promise<ProjectActivity> {
    const commits = await commitsOf(project, weeks);
    const gate = gatesOf(project.id);
    const created = tasksOf(project.id, weeks);
    const checked = checksOf(project.id, weeks);
    const events = [...commits.events, ...gate.events, ...created.events, ...checked.events]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, EVENTS);
    return {
      checks: checked.counts,
      commits: commits.counts,
      events,
      gateStartedAt: gate.startedAt,
      projectId: project.id,
      tasks: created.counts
    };
  }

  return {
    async read(): Promise<Result<ActivityOverview>> {
      const [listError, projects] = repository.list();
      if (listError) return [listError, null];
      const weeks = weekStarts(now());
      try {
        const activity = await Promise.all(projects.map((project) => activityOf(project, weeks)));
        return [null, { projects: activity, weeks: weeks.map((week) => week.toISOString()) }];
      } catch (error) {
        return [categorizeServiceError(error, "Read activity"), null];
      }
    }
  };
}
