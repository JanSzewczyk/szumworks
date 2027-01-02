import { getLogger } from "@logtape/logtape";
import type { Project } from "@szumworks/shared/project";
import { CiState, type Outcome, type OutcomeInput, RunStatus } from "@szumworks/shared/run";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/service-error";
import { and, eq, isNotNull } from "drizzle-orm";
import i18next from "i18next";
import type { CodeHost } from "#adapters/code-host";
import { git, resolveBranch } from "#catalog/git";
import type { CatalogRepository } from "#catalog/repository";
import type { AppDatabase } from "#db/client";
import { runOutcomes, runs as runTable } from "#db/schema";
import type { RunRepository } from "#engine/repository";
import { repositorySlug } from "#scheduler/github";

const log = getLogger(["app", "statistics", "outcomes"]);

const LOOK_MS = 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

/** A revert or a red main branch comes soon after the merge, if at all. Later ones the user marks. */
const WATCHED_DAYS = 30;

const FETCH_TIMEOUT_MS = 60_000;

type OutcomeRow = typeof runOutcomes.$inferSelect;
type Merged = { run: typeof runTable.$inferSelect; outcome: OutcomeRow | null };
type Commit = { at: Date; hash: string; text: string };

/** The commit that takes a change back: git names the commit, GitHub's button the pull request. */
export function revertOf(
  commits: ReadonlyArray<Commit>,
  { commits: own, pull }: { commits: ReadonlyArray<string>; pull: string | null }
): Commit | null {
  return (
    commits.find(({ text }) => {
      const named = [...text.matchAll(/This reverts commit ([0-9a-f]{7,40})/g)].map((match) => match[1] ?? "");
      const isOwn = named.some((hash) => own.some((commit) => commit.startsWith(hash)));
      return isOwn || (pull !== null && text.split("\n").some((line) => line.trim() === `Reverts ${pull}`));
    }) ?? null
  );
}

/** `owner/repo#12`, as GitHub writes it. */
function pullReference(url: string | null): string | null {
  const match = /github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)/.exec(url ?? "");
  return match ? `${match[1]}#${match[2]}` : null;
}

async function commitsSince(project: Project, since: Date): Promise<Array<Commit>> {
  await git(project.path, ["fetch", "--quiet", "--no-tags", "origin", project.mainBranch], FETCH_TIMEOUT_MS);
  const [branchError, revision] = await resolveBranch(project.path, project.mainBranch);
  if (branchError) return [];
  const format = "--format=%H%x00%cI%x00%B%x01";
  const [error, output] = await git(project.path, ["log", revision.commit, `--since=${since.toISOString()}`, format]);
  if (error) return [];
  return output
    .split("\x01")
    .map((entry) => entry.trim().split("\0"))
    .flatMap(([hash, at, text]) => (hash && at ? [{ at: new Date(at), hash, text: text ?? "" }] : []));
}

/**
 * Finds out what became of merged changes: the checks of the main branch on the merge commit and a revert. A bug found
 * later cannot be told from any other work, so that is for the user to say.
 */
export function createOutcomes({
  codeHost,
  database: { orm },
  now = () => new Date(),
  projects,
  runs
}: {
  codeHost: CodeHost;
  database: AppDatabase;
  now?(): Date;
  projects: CatalogRepository;
  runs: RunRepository;
}) {
  let timer: NodeJS.Timeout | undefined;
  let looking: Promise<void> | null = null;

  /** Recent changes, and older ones nobody has looked at yet. */
  function due(): Array<Merged> {
    const from = now().getTime() - WATCHED_DAYS * DAY_MS;
    return orm
      .select({ outcome: runOutcomes, run: runTable })
      .from(runTable)
      .leftJoin(runOutcomes, eq(runOutcomes.runId, runTable.id))
      .where(and(eq(runTable.status, RunStatus.MERGED), isNotNull(runTable.prUrl)))
      .all()
      .filter(({ outcome, run }) => !outcome?.checkedAt || (run.finishedAt?.getTime() ?? 0) >= from);
  }

  async function check({ outcome, run }: Merged, project: Project, commits: ReadonlyArray<Commit>): Promise<void> {
    const values: Partial<OutcomeRow> = {};
    const isKnown = outcome?.mergeCommit && outcome.isEdited !== null;
    if (!isKnown) {
      const [error, pull] = await codeHost.merged(run.prUrl ?? "");
      if (error) {
        log.debug("Read merged pull request failed", { error, runId: run.id });
        return;
      }
      if (pull) {
        values.mergeCommit = pull.mergeCommit;
        values.isEdited = pull.headCommit !== run.publishedCommit;
      }
    }
    const mergeCommit = values.mergeCommit ?? outcome?.mergeCommit ?? null;
    const slug = repositorySlug(project.remoteUrl);
    const isPending = !outcome?.ci || outcome.ci === CiState.PENDING || outcome.ci === CiState.NONE;
    if (mergeCommit && slug && isPending) {
      const [error, ci] = await codeHost.commitCi(slug, mergeCommit);
      if (!error) values.ci = ci;
    }
    /** Found once. After that the user may say it was not so. */
    if (!(outcome?.revertedAt || outcome?.revertCommit)) {
      const own = [mergeCommit, run.publishedCommit].filter((commit) => commit !== null);
      const revert = revertOf(commits, { commits: own, pull: pullReference(run.prUrl) });
      if (revert) {
        values.revertCommit = revert.hash;
        values.revertedAt = revert.at;
      }
    }
    runs.saveOutcome(run.id, { ...values, checkedAt: now() });
  }

  async function look(): Promise<void> {
    const merged = due();
    for (const projectId of new Set(merged.map(({ run }) => run.projectId))) {
      const [error, project] = projects.find(projectId);
      if (error) continue;
      const own = merged.filter(({ run }) => run.projectId === projectId);
      const since = Math.min(...own.map(({ run }) => run.createdAt.getTime()));
      const commits = await commitsSince(project, new Date(since));
      for (const item of own) await check(item, project, commits);
    }
  }

  function tick(): Promise<void> {
    looking ??= look()
      .catch((error: unknown) => log.error("Look at merged changes failed", { error }))
      .finally(() => {
        looking = null;
      });
    return looking;
  }

  return {
    async idle(): Promise<void> {
      await looking;
    },

    /** What the user says stands over what was found. */
    mark(runId: string, { bugNote, hasBug, isReverted }: OutcomeInput): Result<Outcome> {
      if (runs.find(runId)?.status !== RunStatus.MERGED) {
        return [new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:outcomeNotMerged")), null];
      }
      const before = runs.outcome(runId);
      function date(value: string | null | undefined): Date {
        return value ? new Date(value) : now();
      }
      runs.saveOutcome(runId, {
        bugAt: hasBug ? date(before?.bugAt) : null,
        bugNote: hasBug ? bugNote : "",
        revertedAt: isReverted ? date(before?.revertedAt) : null
      });
      const saved = runs.outcome(runId);
      return saved ? [null, saved] : [new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:noRun")), null];
    },

    start(): void {
      timer = setInterval(() => void tick(), LOOK_MS);
      timer.unref();
      void tick();
    },

    stop(): void {
      clearInterval(timer);
    },

    tick
  };
}
