import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ApiPath } from "@szumworks/shared/constants/api";
import type { FolderListing, ProjectsFolder } from "@szumworks/shared/schemas/folder";
import type { Project } from "@szumworks/shared/schemas/project";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import { folderRoutes } from "#catalog/folder-routes";
import { createFolders, type Folders } from "#catalog/folders";
import { createApp } from "#http/app";
import { openStorage, type Storage } from "#system/storage";

const HOST = "127.0.0.1:4310";

/** `home` with a sibling that starts with the same name, and everything else outside it. */
let tmp: string;
let home: string;
let outside: string;
let storage: Storage;
let added: Array<string>;
let folders: Folders;

function folder(...parts: Array<string>): string {
  const target = path.join(...parts);
  mkdirSync(target, { recursive: true });
  return target;
}

function repository(changed: string, ...parts: Array<string>): string {
  const root = folder(...parts);
  folder(root, ".git");
  const head = path.join(root, ".git", "HEAD");
  writeFileSync(head, "ref: refs/heads/main\n");
  utimesSync(head, new Date(changed), new Date(changed));
  return root;
}

function create(at: string): Folders {
  return createFolders({
    database: storage.database,
    home: at,
    projects: { list: () => [null, added.map((item) => ({ path: item }) as Project)] }
  });
}

function names(listing: FolderListing | null): Array<string> {
  return listing?.folders.map((item) => item.name) ?? [];
}

beforeEach(async () => {
  tmp = realpathSync.native(mkdtempSync(path.join(tmpdir(), "szumworks-folders-")));
  home = folder(tmp, "jan");
  outside = folder(tmp, "jan2");
  repository("2026-01-01T00:00:00Z", outside, "secret");
  added = [];
  const [error, opened] = await openStorage(path.join(tmp, "data"));
  if (error) throw error;
  storage = opened;
  folders = create(home);
});

afterEach(() => {
  storage.close();
  rmSync(tmp, { force: true, recursive: true });
});

describe("browse", () => {
  test("lists plain folders, then repositories, without hidden ones and files", () => {
    folder(home, "notes");
    folder(home, ".ssh");
    repository("2026-01-02T00:00:00Z", home, "app");
    writeFileSync(path.join(home, "file.txt"), "");

    const [error, listing] = folders.browse("~");

    expect(error).toBeNull();
    expect(listing?.folder).toEqual({ label: "~", path: home });
    expect(listing?.folders).toEqual([
      expect.objectContaining({ changedAt: null, name: "notes", repository: false }),
      expect.objectContaining({ changedAt: "2026-01-02T00:00:00.000Z", name: "app", repository: true })
    ]);
  });

  test("gives the way down from the home folder", () => {
    const deep = folder(home, "a", "b");

    const [, listing] = folders.browse(deep);

    expect(listing?.trail).toEqual([
      { label: "~", name: "~", path: home },
      { label: "~/a", name: "a", path: path.join(home, "a") },
      { label: "~/a/b", name: "b", path: deep }
    ]);
  });

  test("marks the repositories that are projects", () => {
    added = [repository("2026-01-02T00:00:00Z", home, "app")];

    const [, listing] = folders.browse("~");

    expect(listing?.folders[0]?.added).toBe(true);
  });

  test("refuses a relative path", () => {
    const [error] = folders.browse("Documents");

    expect(error?.code).toBe("validation");
  });

  test("answers that a missing folder or a file is not a folder", () => {
    writeFileSync(path.join(home, "file.txt"), "");

    expect(folders.browse("~/nothing")[0]?.code).toBe("validation");
    expect(folders.browse("~/file.txt")[0]?.code).toBe("validation");
  });

  test.each([
    ["..", () => `${home}/..`],
    ["~/..", () => "~/.."],
    ["a dot segment under home", () => "~/a/../../jan2"],
    ["the root", () => "/"],
    ["a folder elsewhere", () => outside],
    ["a sibling with the same prefix", () => `${home}2/secret`],
    ["a missing path outside", () => `${tmp}/nothing`]
  ])("does not leave the home folder through %s", (_case, input) => {
    folder(home, "a");

    const [error, listing] = folders.browse(input());

    expect(listing).toBeNull();
    expect(error?.code).toBe("permission-denied");
  });

  test("does not follow a link out of the home folder, at the end of the path or in the middle", () => {
    symlinkSync(outside, path.join(home, "door"));

    expect(folders.browse("~/door")[0]?.code).toBe("permission-denied");
    expect(folders.browse("~/door/secret")[0]?.code).toBe("permission-denied");
    expect(names(folders.browse("~")[1])).toEqual([]);
  });

  test("takes `..` after a link as text, so it stays where it was typed", () => {
    symlinkSync(folder(outside, "deep"), path.join(home, "door"));

    const [, listing] = folders.browse("~/door/..");

    expect(listing?.folder.path).toBe(home);
  });

  test("follows a link that stays inside the home folder", () => {
    const target = repository("2026-01-02T00:00:00Z", home, "work", "app");
    symlinkSync(target, path.join(home, "shortcut"));

    const [, listing] = folders.browse("~");

    expect(listing?.folders.find((item) => item.name === "shortcut")?.path).toBe(target);
  });

  test("works when the home folder is itself a link", () => {
    folder(home, "notes");
    const alias = path.join(tmp, "alias");
    symlinkSync(home, alias);
    const linked = create(alias);

    expect(names(linked.browse("~")[1])).toEqual(["notes"]);
    expect(names(linked.browse(path.join(alias, "notes"))[1])).toEqual([]);
    expect(linked.browse(`${alias}/..`)[0]?.code).toBe("permission-denied");
  });
});

describe("projects folder", () => {
  test("has none until one is chosen", () => {
    expect(folders.projectsFolder()[1]).toEqual({ added: 0, folder: null, missing: false, repositories: [] });
  });

  test("lists what can be added, the last changed first, and counts what is added", () => {
    const main = folder(home, "Projects");
    repository("2026-01-01T00:00:00Z", main, "old");
    repository("2026-03-01T00:00:00Z", main, "new");
    added = [repository("2026-02-01T00:00:00Z", main, "mine")];
    folder(main, "not-a-repository");
    symlinkSync(path.join(outside, "secret"), path.join(main, "elsewhere"));
    symlinkSync(path.join(main, "old"), path.join(main, "old-again"));

    const [error, saved] = folders.saveProjectsFolder("~/Projects");

    expect(error).toBeNull();
    expect(saved?.folder).toEqual({ label: "~/Projects", path: main });
    expect(saved?.added).toBe(1);
    expect(saved?.repositories.map((item) => item.path)).toEqual([path.join(main, "new"), path.join(main, "old")]);
    expect(folders.projectsFolder()[1]).toEqual(saved);
  });

  test("does not save a folder outside the home folder", () => {
    symlinkSync(outside, path.join(home, "door"));

    expect(folders.saveProjectsFolder(outside)[0]?.code).toBe("permission-denied");
    expect(folders.saveProjectsFolder("~/door")[0]?.code).toBe("permission-denied");
    expect(folders.projectsFolder()[1]?.folder).toBeNull();
  });

  test("says when the chosen folder is gone, and does not list what a link put in its place", () => {
    const main = folder(home, "Projects");
    folders.saveProjectsFolder(main);
    rmSync(main, { recursive: true });

    expect(folders.projectsFolder()[1]).toMatchObject({ missing: true, repositories: [] });

    symlinkSync(outside, main);

    expect(folders.projectsFolder()[1]).toMatchObject({ missing: true, repositories: [] });
  });
});

describe("routes", () => {
  function app() {
    return createApp({
      ports: [4310],
      routes: folderRoutes({ folders }),
      status: () => storage.status(),
      webDir: tmp
    });
  }

  test("browses and saves under /api, behind the origin check", async () => {
    folder(home, "Projects");
    const server = app();

    const saved = await server.request(ApiPath.PROJECTS_FOLDER, {
      body: JSON.stringify({ path: "~/Projects" }),
      headers: { host: HOST },
      method: "PUT"
    });
    const read = await server.request(ApiPath.PROJECTS_FOLDER, { headers: { host: HOST } });
    const listed = await server.request(ApiPath.FOLDERS, { headers: { host: HOST } });
    const foreign = await server.request(ApiPath.FOLDERS, {
      headers: { host: HOST, origin: "http://localhost:3000" }
    });

    expect(saved.status).toBe(200);
    expect(((await read.json()) as ProjectsFolder).folder?.label).toBe("~/Projects");
    expect(((await listed.json()) as FolderListing).folders).toHaveLength(1);
    expect(foreign.status).toBe(403);
  });

  test("refuses a path outside the home folder", async () => {
    const response = await app().request(`${ApiPath.FOLDERS}?path=${encodeURIComponent(outside)}`, {
      headers: { host: HOST }
    });

    expect(response.status).toBe(403);
  });
});
