import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createProcessRegistry, killGroup } from "#adapters/processes";
import { processGroups } from "#db/schema";
import { openStorage, type Storage } from "#system/storage";

let home: string;
let storage: Storage;
let child: ChildProcess;

function start(command: string, cwd: string): number {
  child = spawn("/bin/sh", ["-c", command], { cwd, detached: true, stdio: "ignore" });
  if (child.pid === undefined) throw new Error("The command did not start");
  return child.pid;
}

function isAlive(group: number): boolean {
  try {
    process.kill(-group, 0);
    return true;
  } catch {
    return false;
  }
}

beforeEach(async () => {
  home = realpathSync(mkdtempSync(path.join(tmpdir(), "szumworks-processes-")));
  const [error, opened] = await openStorage(home);
  if (error) throw error;
  storage = opened;
});

afterEach(() => {
  if (child.pid !== undefined) killGroup(child.pid);
  storage.close();
  rmSync(home, { force: true, recursive: true });
});

test("the next start stops a command that outlived a killed server", async () => {
  const pid = start("sleep 30; true", home);
  createProcessRegistry(storage.database, { dataDir: home }).track(pid, "npm test");

  const stopped = await createProcessRegistry(storage.database, { dataDir: home }).reap();

  if (child.signalCode === null) await once(child, "exit");
  expect(stopped).toBe(1);
  /** The shell's own child stays in the group until the system has reaped it. */
  await expect.poll(() => isAlive(pid)).toBe(false);
  expect(storage.database.orm.select().from(processGroups).all()).toEqual([]);
});

test("a pid taken over by another program is left alone", async () => {
  const pid = start("sleep 30; true", home);
  const values = { label: "npm test", pid, startedAt: new Date(Date.now() - 60 * 60_000) };
  storage.database.orm.insert(processGroups).values(values).run();

  const stopped = await createProcessRegistry(storage.database, { dataDir: home }).reap();

  expect(stopped).toBe(0);
  expect(isAlive(pid)).toBe(true);
  expect(storage.database.orm.select().from(processGroups).all()).toEqual([]);
});

test("a command that has ended is forgotten", () => {
  const registry = createProcessRegistry(storage.database, { dataDir: home });

  const forget = registry.track(start("true", home), "true");
  forget();

  expect(storage.database.orm.select().from(processGroups).all()).toEqual([]);
});
