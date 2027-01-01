import { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import type { FileChange } from "@szumworks/shared/schemas/run";
import { ChangeKind } from "@szumworks/shared/types/run";
import { git } from "#catalog/git";

/** Folders of runs, beside the ones of gate runs in the same place. */
const PREFIX = "run-";

const WORKTREE_TIMEOUT_MS = 5 * 60_000;

/** Longer diffs of one file are not sent to the page. */
const MAX_PATCH = 200_000;

const IDENTITY = ["-c", "user.name=Szumworks", "-c", "user.email=szumworks@localhost"];

/**
 * A task's checkout. Git is told where its data is instead of reading it from the checkout, which an agent could
 * have changed to point at a configuration of its own.
 */
export type Worktree = {
  folder: string;
  project: string;
  git(args: Array<string>, timeoutMs?: number): Promise<Result<string>>;
};

export function worktreeFolder(worktreesDir: string, runId: string): string {
  return path.join(worktreesDir, `${PREFIX}${runId}`);
}

async function commonDir(project: string): Promise<Result<string>> {
  const [error, folder] = await git(project, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  return error ? [error, null] : [null, folder];
}

export async function openWorktree(project: string, folder: string): Promise<Result<Worktree>> {
  const [error, common] = await commonDir(project);
  if (error) return [error, null];
  const gitDir = path.join(common, "worktrees", path.basename(folder));
  if (!(existsSync(folder) && existsSync(gitDir))) {
    return [new ServiceError(ServiceErrorCode.NOT_FOUND, `worktree ${folder}`), null];
  }
  const own = [`--git-dir=${gitDir}`, `--work-tree=${folder}`, "-c", "core.fsmonitor=false"];
  return [
    null,
    { folder, git: (args, timeoutMs) => git(folder, [...own, ...args], timeoutMs ?? WORKTREE_TIMEOUT_MS), project }
  ];
}

/** Takes away the checkout and the branch. Missing ones are fine: a clean-up may run twice. */
export async function removeWorktree(project: string, folder: string, branch: string): Promise<void> {
  await git(project, ["worktree", "remove", "--force", folder]);
  rmSync(folder, { force: true, recursive: true });
  await git(project, ["worktree", "prune"]);
  await git(project, ["branch", "-D", branch]);
}

export async function createWorktree(
  project: string,
  folder: string,
  { branch, commit }: { branch: string; commit: string }
): Promise<Result<Worktree>> {
  /** What an interrupted preparation left. */
  await removeWorktree(project, folder, branch);
  const [error] = await git(project, ["worktree", "add", "-b", branch, folder, commit], WORKTREE_TIMEOUT_MS);
  if (error) return [error, null];
  return openWorktree(project, realpathSync(folder));
}

/** Puts the checkout back to a commit. `all` also removes ignored files, such as installed dependencies. */
export async function resetWorktree(tree: Worktree, commit: string, { all }: { all: boolean }): Promise<Result<true>> {
  const [resetError] = await tree.git(["reset", "--hard", commit]);
  if (resetError) return [resetError, null];
  const [cleanError] = await tree.git(["clean", all ? "-ffdx" : "-ffd"]);
  return cleanError ? [cleanError, null] : [null, true];
}

/** The module a file belongs to: the deepest of the folders it is in. */
export function ownerOf(file: string, modulePaths: ReadonlyArray<string>): string | null {
  const clean = path.posix.normalize(file);
  return (
    modulePaths
      .filter((folder) => folder === "." || clean.startsWith(`${folder}/`))
      .sort((a, b) => (b === "." ? 0 : b.length) - (a === "." ? 0 : a.length))[0] ?? null
  );
}

function lines(output: string): Array<string> {
  return output.split("\0").filter(Boolean);
}

export type Settled = { commit: string; changed: Array<string>; reverted: Array<string> };

/**
 * Saves what a step changed as a commit, and first takes back every file it was not allowed to change. This is the
 * check that counts: a shell command can write where the editing tools refuse to.
 */
export async function settleWorktree(
  tree: Worktree,
  { start, message, allows }: { start: string; message: string; allows(file: string): boolean }
): Promise<Result<Settled>> {
  async function run(args: Array<string>): Promise<string> {
    const [error, output] = await tree.git(args);
    if (error) throw error;
    return output;
  }
  async function changes(): Promise<Array<string>> {
    return lines(await run(["diff", "--cached", "--name-only", "--no-renames", "-z", start]));
  }

  try {
    /** Commits made by the step itself are taken apart again, so everything in them is checked too. */
    await run(["reset", "--soft", start]);
    await run(["add", "--all"]);
    const reverted = (await changes()).filter((file) => !allows(file));
    if (reverted.length > 0) {
      const before = new Set(lines(await run(["ls-tree", "-r", "-z", "--name-only", start])));
      for (const file of reverted) {
        await run(["--literal-pathspecs", "rm", "--cached", "--force", "--ignore-unmatch", "--quiet", "--", file]);
        rmSync(path.join(tree.folder, file), { force: true, recursive: true });
        if (before.has(file)) await run(["--literal-pathspecs", "checkout", start, "--", file]);
      }
    }
    const changed = await changes();
    if (changed.length > 0) await run([...IDENTITY, "commit", "--no-gpg-sign", "--quiet", "-m", message]);
    return [null, { changed, commit: await run(["rev-parse", "HEAD"]), reverted }];
  } catch (error) {
    return [error instanceof ServiceError ? error : new ServiceError(ServiceErrorCode.INTERNAL, String(error)), null];
  }
}

/** Files the server itself writes into the change, as one commit. Without a difference nothing is committed. */
export async function commitFiles(
  tree: Worktree,
  { files, message, start }: { files: ReadonlyArray<{ path: string; content: string }>; message: string; start: string }
): Promise<Result<string>> {
  const [resetError] = await resetWorktree(tree, start, { all: false });
  if (resetError) return [resetError, null];
  const root = realpathSync(tree.folder);
  for (const file of files) {
    const target = path.join(root, file.path);
    const parent = path.dirname(target);
    mkdirSync(parent, { recursive: true });
    /** A link left there by the change would lead the server out of the checkout. */
    if (realpathSync(parent) !== parent) return [new ServiceError(ServiceErrorCode.VALIDATION, file.path), null];
    rmSync(target, { force: true });
    writeFileSync(target, file.content);
  }
  const [error, settled] = await settleWorktree(tree, { allows: () => true, message, start });
  return error ? [error, null] : [null, settled.commit];
}

/** One commit with the whole change, as the user publishes it. Nothing in the checkout moves. */
export async function squash(
  tree: Worktree,
  { base, head, message }: { base: string; head: string; message: string }
): Promise<Result<string>> {
  const [treeError, content] = await tree.git(["rev-parse", `${head}^{tree}`]);
  if (treeError) return [treeError, null];
  /** The user's own identity signs the published commit, as for any other of their commits. */
  return tree.git(["commit-tree", content, "-p", base, "-m", message]);
}

export async function readPatch(tree: Worktree, base: string, head: string): Promise<Result<string>> {
  return tree.git(["diff", "--no-color", "--no-ext-diff", "--no-textconv", "--find-renames", base, head]);
}

function changeOf(section: string): ChangeKind {
  if (/^new file mode /m.test(section)) return ChangeKind.ADDED;
  if (/^deleted file mode /m.test(section)) return ChangeKind.DELETED;
  return /^rename from /m.test(section) ? ChangeKind.RENAMED : ChangeKind.MODIFIED;
}

/** Git quotes a path only when it holds a quote, a backslash or a control character. */
function pathOf(section: string): string {
  const named = /^rename to (.+)$/m.exec(section) ?? /^\+\+\+ (?:b\/(.+?)|"b\/(.+)")\t?$/m.exec(section);
  const removed = /^--- (?:a\/(.+?)|"a\/(.+)")\t?$/m.exec(section);
  const header = /^diff --git .+ (?:b\/(.+)|"b\/(.+)")$/m.exec(section);
  const match = named ?? removed ?? header;
  return match?.[1] ?? match?.[2] ?? "";
}

/** Splits a diff into its files. */
export function parsePatch(patch: string): Array<FileChange> {
  return patch
    .split(/^(?=diff --git )/m)
    .filter((section) => section.startsWith("diff --git "))
    .map((section) => {
      const start = section.search(/^@@ /m);
      const body = start === -1 ? "" : section.slice(start);
      const head = start === -1 ? section : section.slice(0, start);
      return {
        additions: body.match(/^\+/gm)?.length ?? 0,
        change: changeOf(head),
        deletions: body.match(/^-/gm)?.length ?? 0,
        patch: body.length > MAX_PATCH ? "" : body,
        path: pathOf(head)
      };
    });
}

/**
 * The project's rules for its contributors, with the files they include. Read from the commit the run started
 * from, so that no step can rewrite the rules of the next one.
 */
export async function readProjectRules(
  tree: Worktree,
  commit: string,
  modulePaths: ReadonlyArray<string>
): Promise<string> {
  const seen = new Set<string>();
  async function read(file: string, depth: number): Promise<string> {
    if (seen.has(file) || depth > 4) return "";
    seen.add(file);
    const [error, content] = await tree.git(["show", `${commit}:${file}`]);
    if (error) return "";
    const included = [...content.matchAll(/^@([\w./-]+)\s*$/gm)].map((match) =>
      path.posix.normalize(path.posix.join(path.posix.dirname(file), match[1] ?? ""))
    );
    const parts = [`<file path="${file}">\n${content.trim()}\n</file>`];
    for (const name of included) if (!name.startsWith("..")) parts.push(await read(name, depth + 1));
    return parts.filter(Boolean).join("\n");
  }
  const folders = ["", ...modulePaths.filter((item) => item !== ".").map((item) => `${item}/`)];
  const rules: Array<string> = [];
  for (const folder of folders) {
    for (const name of ["CLAUDE.md", "AGENTS.md"]) rules.push(await read(`${folder}${name}`, 0));
  }
  return rules.filter(Boolean).join("\n");
}
