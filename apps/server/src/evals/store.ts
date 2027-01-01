import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import i18next from "i18next";
import { git } from "#catalog/git";
import { isTestFile } from "#engine/access";

const COPY_TIMEOUT_MS = 10 * 60_000;

const IDENTITY = ["-c", "user.name=Szumworks", "-c", "user.email=szumworks@localhost"];

export type CaseStore = ReturnType<typeof createCaseStore>;

function unwrap<T>([error, data]: Result<T>): T {
  if (error) throw error;
  return data;
}

/** The last newline of a patch is part of it, and reading it from git or from a file may have taken it away. */
function asPatch(text: string): string {
  return text.endsWith("\n") ? text : `${text}\n`;
}

/**
 * The commits of the cases, in a repository of their own. The project's repository forgets commits that no branch
 * holds, and a case needs its two for as long as it exists. The solution is only ever here: the repository a trial
 * works in is made from the base alone.
 */
export function createCaseStore({ folder, reposDir }: { folder: string; reposDir: string }) {
  async function open(): Promise<void> {
    if (existsSync(path.join(folder, "HEAD"))) return;
    mkdirSync(folder, { mode: 0o700, recursive: true });
    unwrap(await git(folder, ["init", "--quiet", "--bare"]));
  }

  function refOf(id: string, name: "base" | "solution"): string {
    return `refs/cases/${id}/${name}`;
  }

  async function fetch(from: string, commit: string, ref: string): Promise<boolean> {
    const [error] = await git(folder, ["fetch", "--quiet", "--no-tags", from, `+${commit}:${ref}`], COPY_TIMEOUT_MS);
    return !error;
  }

  /** The change once more, from the diff that was kept when its commits went. */
  async function rebuild(id: string, patch: string): Promise<void> {
    const tree = mkdtempSync(path.join(reposDir, "rebuild-"));
    try {
      const file = path.join(folder, `${id}.patch`);
      unwrap(await git(folder, ["worktree", "add", "--quiet", "--detach", "--force", tree, refOf(id, "base")]));
      try {
        writeFileSync(file, asPatch(patch), { mode: 0o600 });
        unwrap(await git(tree, ["apply", "--index", "--whitespace=nowarn", file]));
      } finally {
        rmSync(file, { force: true });
      }
      unwrap(await git(tree, [...IDENTITY, "commit", "--quiet", "--no-gpg-sign", "-m", "solution"]));
      const commit = unwrap(await git(tree, ["rev-parse", "HEAD"]));
      unwrap(await git(folder, ["update-ref", refOf(id, "solution"), commit]));
    } finally {
      await git(folder, ["worktree", "remove", "--force", tree]);
      rmSync(tree, { force: true, recursive: true });
      await git(folder, ["worktree", "prune"]);
    }
  }

  return {
    /** Keeps where a case begins and where it ended. Returns the commit of the end. */
    async keep(
      id: string,
      {
        base,
        ends,
        patch,
        project
      }: { base: string; ends: ReadonlyArray<string>; patch: string | null; project: string }
    ): Promise<Result<string>> {
      try {
        await open();
        mkdirSync(reposDir, { mode: 0o700, recursive: true });
        if (!(await fetch(project, base, refOf(id, "base")))) {
          return [new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:caseBaseGone")), null];
        }
        let isKept = false;
        for (const end of ends) isKept ||= await fetch(project, end, refOf(id, "solution"));
        if (!isKept && patch === null) {
          return [new ServiceError(ServiceErrorCode.NOT_FOUND, i18next.t("errors:caseSolutionGone")), null];
        }
        if (!isKept && patch?.trim() === "") {
          unwrap(await git(folder, ["update-ref", refOf(id, "solution"), refOf(id, "base")]));
        } else if (!isKept) {
          await rebuild(id, patch ?? "");
        }
        return git(folder, ["rev-parse", refOf(id, "solution")]);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        const message = i18next.t("errors:caseNotKept", { reason });
        return [new ServiceError(ServiceErrorCode.VALIDATION, message, { cause: error }), null];
      }
    },

    /**
     * Puts the hidden tests into a checkout. Git writes them itself, so a link the change may have left there leads
     * nowhere, and a test the known answer had removed is removed here too.
     */
    async placeTests(id: string, tree: string, tests: ReadonlyArray<string>): Promise<Result<true>> {
      const solution = refOf(id, "solution");
      const own = ["-c", "core.bare=false", `--git-dir=${folder}`, `--work-tree=${tree}`];
      const [listError, list] = await git(folder, ["ls-tree", "-r", "-z", "--name-only", solution]);
      if (listError) return [listError, null];
      const present = new Set(list.split("\0"));
      const kept = tests.filter((file) => present.has(file));
      const gone = tests.filter((file) => !present.has(file));
      if (kept.length > 0) {
        const source = [`--source=${solution}`, "--worktree", "--", ...kept];
        const [error] = await git(tree, [...own, "--literal-pathspecs", "restore", ...source]);
        if (error) return [error, null];
      }
      for (const file of gone) {
        const [error] = await git(tree, [
          "--literal-pathspecs",
          "rm",
          "--force",
          "--quiet",
          "--ignore-unmatch",
          "--",
          file
        ]);
        if (error) return [error, null];
      }
      return [null, true];
    },

    async remove(id: string): Promise<void> {
      for (const name of ["base", "solution"] as const) await git(folder, ["update-ref", "-d", refOf(id, name)]);
      await git(folder, ["gc", "--auto", "--quiet"]);
    },

    /**
     * A repository with the history that led to the base and nothing after it: no remote, no other branch, no object
     * of the solution.
     */
    async repositoryFor(id: string, name: string, branch: string): Promise<Result<string>> {
      const repo = path.join(reposDir, name);
      rmSync(repo, { force: true, recursive: true });
      mkdirSync(repo, { mode: 0o700, recursive: true });
      const [initError] = await git(repo, ["init", "--quiet", "-b", branch]);
      if (initError) return [initError, null];
      const source = [folder, `${refOf(id, "base")}:refs/heads/${branch}`];
      /** The branch is checked out in name only; the folder stays empty. */
      const [error] = await git(
        repo,
        ["fetch", "--quiet", "--no-tags", "--update-head-ok", "--no-write-fetch-head", ...source],
        COPY_TIMEOUT_MS
      );
      return error ? [error, null] : [null, repo];
    },

    /** The same with the known answer as its branch, to see whether it still holds. */
    async solutionFor(id: string, repo: string): Promise<Result<string>> {
      const [error] = await git(
        repo,
        ["fetch", "--quiet", "--no-tags", "--no-write-fetch-head", folder, refOf(id, "solution")],
        COPY_TIMEOUT_MS
      );
      return error ? [error, null] : git(folder, ["rev-parse", refOf(id, "solution")]);
    }
  };
}

/** Test files a diff touches, with both names of a moved one. */
export function testFilesOf(paths: ReadonlyArray<string>): Array<string> {
  return [...new Set(paths)].filter(isTestFile).sort((a, b) => a.localeCompare(b));
}
