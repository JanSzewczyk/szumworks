import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { CiState } from "@szumworks/shared/types/run";
import i18next from "i18next";
import { z } from "zod";
import { git } from "#catalog/git";
import type { Gh } from "#scheduler/github";

const PUSH_TIMEOUT_MS = 3 * 60_000;

/** CI needs a moment to appear on a new pull request; until then its absence says nothing. */
const CI_GRACE_MS = 2 * 60_000;

/** What tells a GitHub that cannot be reached from one that says no. Only the first is worth waiting for. */
const UNREACHABLE =
  /could not resolve|error connecting|network is (down|unreachable)|timed? ?out|connection (refused|reset|closed)|no such host|unable to access|HTTP 5\d\d|failed to connect|EOF/i;
const DENIED = /\b(40[1-4]|403|denied|not found|authentication failed)\b/i;

export const PullState = { CLOSED: "closed", MERGED: "merged", OPEN: "open" } as const;

export type PullState = (typeof PullState)[keyof typeof PullState];

export type PullRequest = {
  url: string;
  state: PullState;
  ci: CiState;
  headCommit: string;
  /** Branch it goes into, or `null` when GitHub did not say. */
  base: string | null;
  /** Whether GitHub itself has nothing against the merge: no conflict, no missing check, no missing review. */
  isClean: boolean;
};

type MergedPull = { headCommit: string; mergeCommit: string; mergedAt: Date };

type NewPullRequest = { repository: string; branch: string; base: string; title: string; body: string };

/** Everything that leaves the machine. An error that is retryable means GitHub could not be reached. */
export type CodeHost = {
  push(folder: string, commit: string, branch: string): Promise<Result<true>>;
  /** Opens a pull request, or returns the open one of the same branch. */
  openPullRequest(request: NewPullRequest): Promise<Result<PullRequest>>;
  pullRequest(url: string): Promise<Result<PullRequest>>;
  /**
   * Merges only when the pull request still ends with this commit. `mayMerge` is asked last, with nothing between its
   * answer and the merge.
   */
  merge(repository: string, url: string, commit: string, mayMerge?: () => boolean): Promise<Result<true>>;
  /** What a merged pull request has become, or `null` while it is not merged. */
  merged(url: string): Promise<Result<MergedPull | null>>;
  /** Checks of any commit, such as one of the main branch. */
  commitCi(repository: string, commit: string): Promise<Result<CiState>>;
  deleteBranch(repository: string, branch: string): Promise<void>;
};

const Check = z.object({
  conclusion: z.string().nullish(),
  state: z.string().nullish(),
  status: z.string().nullish()
});

const PullRequestAnswer = z.object({
  baseRefName: z.string().nullish(),
  createdAt: z.string(),
  headRefOid: z.string(),
  mergeStateStatus: z.string().nullish(),
  state: z.enum(["OPEN", "CLOSED", "MERGED"]),
  statusCheckRollup: z.array(Check).nullish(),
  url: z.string()
});

const FIELDS = "baseRefName,createdAt,headRefOid,mergeStateStatus,state,statusCheckRollup,url";

const MergedAnswer = z.object({
  headRefOid: z.string(),
  mergeCommit: z.object({ oid: z.string() }).nullable(),
  mergedAt: z.string().nullable()
});

/** The same as in a pull request, but in the words of GitHub's other API. */
const CheckRunsAnswer = z.object({
  check_runs: z.array(z.object({ conclusion: z.string().nullable(), status: z.string() }))
});
const StatusAnswer = z.object({ statuses: z.array(z.object({ state: z.string() })) });

const MERGE_METHODS = z.object({
  allow_merge_commit: z.boolean().optional(),
  allow_rebase_merge: z.boolean().optional(),
  allow_squash_merge: z.boolean().optional()
});

const GREEN = new Set(["SUCCESS", "NEUTRAL", "SKIPPED"]);

/** A check run has a status and, once completed, a conclusion; an older commit status has only a state. */
export function ciOf(checks: ReadonlyArray<z.infer<typeof Check>>): CiState {
  if (checks.length === 0) return CiState.NONE;
  const results = checks.map(({ conclusion, state, status }) => {
    if (state) return state === "PENDING" || state === "EXPECTED" ? CiState.PENDING : state;
    return status === "COMPLETED" ? (conclusion ?? "") : CiState.PENDING;
  });
  if (results.some((result) => result !== CiState.PENDING && !GREEN.has(result))) return CiState.FAILED;
  return results.includes(CiState.PENDING) ? CiState.PENDING : CiState.PASSED;
}

function classify(error: ServiceError): ServiceError {
  const isAway = UNREACHABLE.test(error.message) && !DENIED.test(error.message);
  return new ServiceError(isAway ? ServiceErrorCode.UNAVAILABLE : ServiceErrorCode.INTERNAL, error.message, {
    cause: error
  });
}

export function createCodeHost({ gh, now = () => Date.now() }: { gh: Gh; now?(): number }): CodeHost {
  async function ask<T>(args: Array<string>, schema: z.ZodType<T>): Promise<Result<T>> {
    const [error, output] = await gh(args);
    if (error) return [classify(error), null];
    try {
      return [null, schema.parse(JSON.parse(output))];
    } catch (cause) {
      return [new ServiceError(ServiceErrorCode.INTERNAL, i18next.t("errors:githubUnknownFormat"), { cause }), null];
    }
  }

  function toPullRequest({
    baseRefName,
    createdAt,
    headRefOid,
    mergeStateStatus,
    state,
    statusCheckRollup,
    url
  }: z.infer<typeof PullRequestAnswer>): PullRequest {
    const ci = ciOf(statusCheckRollup ?? []);
    const isFresh = now() - Date.parse(createdAt) < CI_GRACE_MS;
    return {
      base: baseRefName ?? null,
      ci: ci === CiState.NONE && isFresh ? CiState.PENDING : ci,
      headCommit: headRefOid,
      isClean: mergeStateStatus === "CLEAN",
      state: PullState[state],
      url
    };
  }

  async function pullRequest(url: string): Promise<Result<PullRequest>> {
    const [error, answer] = await ask(["pr", "view", url, "--json", FIELDS], PullRequestAnswer);
    return error ? [error, null] : [null, toPullRequest(answer)];
  }

  return {
    async commitCi(repository, commit) {
      const [runsError, runs] = await ask(
        ["api", `repos/${repository}/commits/${commit}/check-runs?per_page=100`],
        CheckRunsAnswer
      );
      if (runsError) return [runsError, null];
      const [statusError, status] = await ask(["api", `repos/${repository}/commits/${commit}/status`], StatusAnswer);
      if (statusError) return [statusError, null];
      return [
        null,
        ciOf([
          ...runs.check_runs.map((run) => ({
            conclusion: run.conclusion?.toUpperCase(),
            status: run.status.toUpperCase()
          })),
          ...status.statuses.map(({ state }) => ({ state: state.toUpperCase() }))
        ])
      ];
    },

    async deleteBranch(repository, branch) {
      /** GitHub may have deleted it already. */
      await gh(["api", "--method", "DELETE", `repos/${repository}/git/refs/heads/${branch}`]);
    },

    async merge(repository, url, commit, mayMerge = () => true) {
      const [error, methods] = await ask(["api", `repos/${repository}`], MERGE_METHODS);
      if (error) return [error, null];
      const method =
        (methods.allow_squash_merge && "--squash") ||
        (methods.allow_merge_commit && "--merge") ||
        (methods.allow_rebase_merge && "--rebase") ||
        "--squash";
      if (!mayMerge()) return [new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("autonomy:stopped")), null];
      const [mergeError] = await gh(["pr", "merge", url, method, "--match-head-commit", commit]);
      return mergeError ? [classify(mergeError), null] : [null, true];
    },

    async merged(url) {
      const [error, answer] = await ask(["pr", "view", url, "--json", "headRefOid,mergeCommit,mergedAt"], MergedAnswer);
      if (error) return [error, null];
      const { headRefOid: headCommit, mergeCommit, mergedAt } = answer;
      return [
        null,
        mergeCommit && mergedAt ? { headCommit, mergeCommit: mergeCommit.oid, mergedAt: new Date(mergedAt) } : null
      ];
    },

    async openPullRequest({ repository, branch, base, title, body }) {
      const list = ["pr", "list", "--repo", repository, "--head", branch, "--state", "open", "--json", FIELDS];
      const [listError, open] = await ask(list, z.array(PullRequestAnswer));
      if (listError) return [listError, null];
      if (open[0]) return [null, toPullRequest(open[0])];
      const [createError, output] = await gh([
        "pr",
        "create",
        "--repo",
        repository,
        "--head",
        branch,
        "--base",
        base,
        "--title",
        title,
        "--body",
        body
      ]);
      if (createError) return [classify(createError), null];
      const url = output.trim().split("\n").at(-1) ?? "";
      return pullRequest(url);
    },

    pullRequest,

    async push(folder, commit, branch) {
      const [error] = await git(folder, ["push", "origin", `${commit}:refs/heads/${branch}`], PUSH_TIMEOUT_MS);
      return error ? [classify(error), null] : [null, true];
    }
  };
}
