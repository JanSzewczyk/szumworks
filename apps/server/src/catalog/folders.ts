import { existsSync, readdirSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import type { FolderEntry, FolderListing, ProjectsFolder } from "@szumworks/shared/schemas/folder";
import i18next from "i18next";

import type { CatalogRepository } from "#catalog/repository";
import type { AppDatabase } from "#db/client";
import { createSettingsStore } from "#system/settings-store";

const SETTING_KEY = "projects-folder";

/** What moves when a repository is committed to, checked out or pulled; the first that exists counts. */
const CHANGE_MARKS = [".git/logs/HEAD", ".git/HEAD", ".git"];

function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/** The path with links resolved and the file system's own letter case, or `null` when there is nothing there. */
function realPath(target: string): string | null {
  try {
    return realpathSync.native(target);
  } catch {
    return null;
  }
}

function isFolder(target: string): boolean {
  try {
    return statSync(target).isDirectory();
  } catch {
    return false;
  }
}

function changedAt(folder: string): string | null {
  for (const mark of CHANGE_MARKS) {
    try {
      return statSync(path.join(folder, mark)).mtime.toISOString();
    } catch {
      /* Not every repository has every mark: a linked worktree's `.git` is a file. */
    }
  }
  return null;
}

function refused(code: ServiceErrorCode, message: string): [ServiceError, null] {
  return [new ServiceError(code, message), null];
}

export type FoldersOptions = {
  database: AppDatabase;
  projects: Pick<CatalogRepository, "list">;
  /** Nothing outside this folder is listed. */
  home?: string;
};

export type Folders = ReturnType<typeof createFolders>;

/** Lists folders of the user's home, so a repository can be picked instead of typed. */
export function createFolders({ database, projects, home = homedir() }: FoldersOptions) {
  const settings = createSettingsStore(database);

  function homeRoot(): string {
    return realPath(home) ?? path.resolve(home);
  }

  function label(folder: string): string {
    const relative = path.relative(homeRoot(), folder);
    if (!isInside(homeRoot(), folder)) return folder;
    return relative ? `~/${relative}` : "~";
  }

  /**
   * The real path of a folder inside the home folder. A path that leaves it, by `..` or by a link, is refused, and the
   * answer is the resolved path, so what is read next is what was checked.
   */
  function locate(input: string): Result<string> {
    const typedFromHome = input === "~" || input.startsWith("~/");
    if (!typedFromHome && !path.isAbsolute(input)) {
      return refused(ServiceErrorCode.VALIDATION, i18next.t("errors:fullPathRequired"));
    }
    const typed = path.resolve(typedFromHome ? path.join(home, input.slice(1)) : input);
    const root = homeRoot();
    /** Before anything is read, so the answer says nothing about what exists outside. */
    if (!isInside(path.resolve(home), typed) && !isInside(root, typed)) {
      return refused(ServiceErrorCode.PERMISSION_DENIED, i18next.t("errors:outsideHome"));
    }
    const folder = realPath(typed);
    if (folder === null) return refused(ServiceErrorCode.VALIDATION, i18next.t("errors:noFolder"));
    if (!isInside(root, folder)) {
      return refused(ServiceErrorCode.PERMISSION_DENIED, i18next.t("errors:outsideHome"));
    }
    if (!isFolder(folder)) return refused(ServiceErrorCode.VALIDATION, i18next.t("errors:noFolder"));
    return [null, folder];
  }

  function addedPaths(): Result<Set<string>> {
    const [error, list] = projects.list();
    if (error) return [error, null];
    return [null, new Set(list.map((project) => realPath(project.path) ?? project.path))];
  }

  /** The folders directly in `parent`, without hidden ones and links that lead outside the home folder. */
  function children(parent: string, added: Set<string>): Result<Array<FolderEntry>> {
    let entries: ReturnType<typeof readDirectory>;
    try {
      entries = readDirectory(parent);
    } catch (error) {
      return [
        new ServiceError(ServiceErrorCode.PERMISSION_DENIED, i18next.t("errors:unreadableFolder"), { cause: error }),
        null
      ];
    }
    const root = homeRoot();
    const found = entries.flatMap((entry): Array<FolderEntry> => {
      if (entry.name.startsWith(".")) return [];
      const joined = path.join(parent, entry.name);
      const folder = entry.isSymbolicLink() ? realPath(joined) : entry.isDirectory() ? joined : null;
      if (folder === null || !isInside(root, folder) || !isFolder(folder)) return [];
      const repository = existsSync(path.join(folder, ".git"));
      return [
        {
          added: added.has(folder),
          changedAt: repository ? changedAt(folder) : null,
          label: label(folder),
          name: entry.name,
          path: folder,
          repository
        }
      ];
    });
    return [null, found];
  }

  function readDirectory(folder: string) {
    return readdirSync(folder, { withFileTypes: true });
  }

  function projectsFolder(): Result<ProjectsFolder> {
    try {
      const stored = settings.read(SETTING_KEY);
      if (typeof stored !== "string") return [null, { added: 0, folder: null, missing: false, repositories: [] }];

      const gone: ProjectsFolder = {
        added: 0,
        folder: { label: label(stored), path: stored },
        missing: true,
        repositories: []
      };
      const [locateError, folder] = locate(stored);
      if (locateError) return [null, gone];
      const [addedError, added] = addedPaths();
      if (addedError) return [addedError, null];
      const [listError, entries] = children(folder, added);
      if (listError) return [null, gone];

      /** Two links to one repository are one repository. */
      const repositories = [...new Map(entries.filter((e) => e.repository).map((e) => [e.path, e])).values()];
      return [
        null,
        {
          added: repositories.filter((entry) => entry.added).length,
          folder: { label: label(folder), path: folder },
          missing: false,
          repositories: repositories
            .filter((entry) => !entry.added)
            .sort((a, b) => (b.changedAt ?? "").localeCompare(a.changedAt ?? "") || a.name.localeCompare(b.name))
        }
      ];
    } catch (error) {
      return [categorizeServiceError(error, "Read projects folder"), null];
    }
  }

  return {
    /** Plain folders first, then repositories, each by name. */
    browse(input: string): Result<FolderListing> {
      const [locateError, folder] = locate(input);
      if (locateError) return [locateError, null];
      const [addedError, added] = addedPaths();
      if (addedError) return [addedError, null];
      const [listError, entries] = children(folder, added);
      if (listError) return [listError, null];

      const root = homeRoot();
      const names = path.relative(root, folder).split(path.sep).filter(Boolean);
      const trail = ["~", ...names].map((name, depth) => {
        const at = path.join(root, ...names.slice(0, depth));
        return { label: label(at), name, path: at };
      });
      return [
        null,
        {
          folder: { label: label(folder), path: folder },
          folders: entries.sort(
            (a, b) => Number(a.repository) - Number(b.repository) || a.name.localeCompare(b.name)
          ),
          trail
        }
      ];
    },

    projectsFolder,

    saveProjectsFolder(input: string): Result<ProjectsFolder> {
      const [error, folder] = locate(input);
      if (error) return [error, null];
      try {
        settings.write(SETTING_KEY, folder);
      } catch (writeError) {
        return [categorizeServiceError(writeError, "Save projects folder"), null];
      }
      return projectsFolder();
    }
  };
}
