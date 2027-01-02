import { execFile } from "node:child_process";
import { rmSync } from "node:fs";
import { promisify } from "node:util";
import { getLogger } from "@logtape/logtape";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import i18next from "i18next";

const log = getLogger(["app", "catalog", "git"]);

const run = promisify(execFile);

const MAX_BUFFER = 20 * 1024 * 1024;
const GIT_TIMEOUT_MS = 60_000;

/**
 * Runs git without a shell. Optional locks are off so that reading a repository never writes its index,
 * and hooks are off so that adding a worktree runs nothing of the repository.
 */
export async function git(cwd: string, args: Array<string>, timeoutMs = GIT_TIMEOUT_MS): Promise<Result<string>> {
  try {
    const { stdout } = await run("git", ["-c", "core.hooksPath=/dev/null", "-c", "core.quotePath=false", ...args], {
      cwd,
      env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" },
      maxBuffer: MAX_BUFFER,
      timeout: timeoutMs
    });
    return [null, stdout.replace(/\n$/, "")];
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr?.trim();
    const message = stderr ? `git ${args[0]}: ${stderr}` : `git ${args[0]} failed`;
    return [new ServiceError(ServiceErrorCode.INTERNAL, message, { cause: error }), null];
  }
}

export async function repositoryRoot(folder: string): Promise<Result<string>> {
  const [error, root] = await git(folder, ["rev-parse", "--show-toplevel"]);
  if (error) {
    return [
      new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:notGitRepository"), { cause: error }),
      null
    ];
  }
  return [null, root];
}

/** `null` is a valid state: a repository may have no `origin`. */
export async function originUrl(root: string): Promise<string | null> {
  const [error, url] = await git(root, ["remote", "get-url", "origin"]);
  return error ? null : url;
}

/** Local and `origin` branch names, without the remote prefix. */
export async function listBranches(root: string): Promise<Result<Array<string>>> {
  const [error, output] = await git(root, ["for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes/origin"]);
  if (error) return [error, null];
  const names = output
    .split("\n")
    .map((ref) => ref.replace(/^refs\/heads\//, "").replace(/^refs\/remotes\/origin\//, ""))
    .filter((name) => name !== "" && name !== "HEAD");
  return [null, [...new Set(names)].sort((a, b) => a.localeCompare(b))];
}

export async function defaultBranch(root: string, branches: Array<string>): Promise<string> {
  const [error, head] = await git(root, ["symbolic-ref", "refs/remotes/origin/HEAD"]);
  if (!error) return head.replace("refs/remotes/origin/", "");
  const common = ["main", "master"].find((name) => branches.includes(name));
  if (common) return common;
  const [, current] = await git(root, ["branch", "--show-current"]);
  return current || "main";
}

export type Revision = { ref: string; commit: string };

/** The state of `origin` as last fetched, or the local branch when there is none. Nothing is fetched. */
export async function resolveBranch(root: string, branch: string): Promise<Result<Revision>> {
  for (const ref of [`refs/remotes/origin/${branch}`, `refs/heads/${branch}`]) {
    const [error, commit] = await git(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
    if (!error) return [null, { commit, ref: ref.replace(/^refs\/(remotes|heads)\//, "") }];
  }
  return [new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:noBranch", { branch })), null];
}

/** Removes a detached worktree; `null` when nothing says any more which repository it belongs to. */
export async function removeCheckout(repository: string | null, folder: string): Promise<void> {
  const [error] = repository ? await git(repository, ["worktree", "remove", "--force", folder]) : [null];
  if (error) log.warn("Remove worktree failed", { error, folder });
  rmSync(folder, { force: true, recursive: true });
}
