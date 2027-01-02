import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import type { Profile } from "@szumworks/shared/schemas/profile";
import type { ScanResult } from "@szumworks/shared/schemas/project";
import i18next from "i18next";

import { defaultBranch, git, listBranches, originUrl, repositoryRoot, resolveBranch } from "#catalog/git";
import { scanTree } from "#catalog/scan";

const CLONE_TIMEOUT_MS = 10 * 60_000;

function expandPath(input: string): string {
  const expanded = input === "~" || input.startsWith("~/") ? path.join(homedir(), input.slice(1)) : input;
  return path.resolve(expanded);
}

/** The repository root the user pointed at, with links resolved, so one repository has one path. */
export async function locateRepository(input: string): Promise<Result<string>> {
  if (!path.isAbsolute(input) && !input.startsWith("~")) {
    return [new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:fullPathRequired")), null];
  }
  const folder = expandPath(input);
  if (!existsSync(folder)) return [new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:noFolder")), null];
  const [error, root] = await repositoryRoot(folder);
  if (error) return [error, null];
  return [null, realpathSync(root)];
}

/** Reads the proposal from the main branch, which may differ from what is checked out. */
export async function scanRepository(
  input: string,
  profiles: Array<Profile>,
  branch?: string
): Promise<Result<ScanResult>> {
  const [locateError, root] = await locateRepository(input);
  if (locateError) return [locateError, null];

  const [branchesError, branches] = await listBranches(root);
  if (branchesError) return [branchesError, null];
  const mainBranch = branch ?? (await defaultBranch(root, branches));

  const [revisionError, revision] = await resolveBranch(root, mainBranch);
  if (revisionError) return [revisionError, null];

  const [listError, listing] = await git(root, ["ls-tree", "-r", "-z", "--name-only", revision.commit]);
  if (listError) return [listError, null];

  const [scanError, proposal] = await scanTree(
    {
      files: listing.split("\0").filter(Boolean),
      async read(file) {
        const [error, content] = await git(root, ["show", `${revision.commit}:${file}`]);
        if (error) throw error;
        return content;
      }
    },
    { mainBranch, profiles, root }
  );
  if (scanError) return [scanError, null];

  return [
    null,
    {
      ...revision,
      branches,
      conflicts: [],
      input: proposal,
      problem: null,
      remoteUrl: await originUrl(root),
      sources: []
    }
  ];
}

/** Clones into a folder that does not exist yet; nothing is ever overwritten. */
export async function cloneRepository(url: string, targetPath: string): Promise<Result<string>> {
  if (!path.isAbsolute(targetPath) && !targetPath.startsWith("~")) {
    return [new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:fullPathRequired")), null];
  }
  const target = expandPath(targetPath);
  if (existsSync(target)) {
    return [new ServiceError(ServiceErrorCode.ALREADY_EXISTS, i18next.t("errors:targetExists")), null];
  }
  const parent = path.dirname(target);
  if (!existsSync(parent)) {
    return [new ServiceError(ServiceErrorCode.VALIDATION, i18next.t("errors:noFolderAt", { folder: parent })), null];
  }
  const [error] = await git(parent, ["clone", "--", url, target], CLONE_TIMEOUT_MS);
  if (error) return [error, null];
  return [null, realpathSync(target)];
}
