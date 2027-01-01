import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import Database from "better-sqlite3";
import { afterEach, beforeEach, expect, test } from "vitest";

import { BackupKind, ensureDailyBackup } from "../db/backup.ts";
import { openDatabase } from "../db/client.ts";
import { MIGRATIONS_DIR, migrateDatabase } from "../db/migrate.ts";
import { prepareDataDir } from "./data-dir.ts";
import { openStorage } from "./storage.ts";

const MIGRATIONS = readdirSync(MIGRATIONS_DIR).filter((name) => name.endsWith(".sql")).length;

let tmp: string;

beforeEach(() => {
  tmp = mkdtempSync(path.join(tmpdir(), "szumworks-"));
});

afterEach(() => {
  rmSync(tmp, { force: true, recursive: true });
});

function backups(root: string): Array<string> {
  return readdirSync(path.join(root, "backups")).sort();
}

async function open(root: string) {
  const [error, storage] = await openStorage(root);
  if (error) throw error;
  return storage;
}

test("creates a private data folder with a migrated database and today's backup", async () => {
  const root = path.join(tmp, "home");

  const storage = await open(root);
  const [, status] = storage.status();
  storage.close();

  expect(statSync(root).mode & 0o777).toBe(0o700);
  expect(status).toMatchObject({ lastBackupAt: expect.any(String), migrationsApplied: MIGRATIONS });
  expect(backups(root)).toEqual([expect.stringMatching(/^daily-\d{4}-\d{2}-\d{2}\.db$/)]);

  const copy = new Database(path.join(root, "backups", backups(root)[0] ?? ""), { readonly: true });
  expect(copy.pragma("integrity_check", { simple: true })).toBe("ok");
  expect(copy.prepare("select count(*) from settings").pluck().get()).toBe(0);
  copy.close();
});

test("a second start reruns no migration and writes no second backup", async () => {
  (await open(tmp)).close();

  const storage = await open(tmp);
  const [, status] = storage.status();
  storage.close();

  expect(status?.migrationsApplied).toBe(MIGRATIONS);
  expect(backups(tmp)).toHaveLength(1);
});

test("keeps the newest 14 daily backups", async () => {
  const [, dataDir] = prepareDataDir(tmp);
  const [, database] = openDatabase(dataDir?.databaseFile ?? "");
  if (!dataDir || !database) throw new Error("setup failed");

  for (let day = 1; day <= 16; day += 1) {
    await ensureDailyBackup(database.sqlite, dataDir.backupsDir, new Date(2027, 0, day));
  }
  database.sqlite.close();

  expect(backups(tmp)).toHaveLength(14);
  expect(backups(tmp)[0]).toBe("daily-2027-01-03.db");
});

test("backs up an existing database before applying a new migration", async () => {
  const [, dataDir] = prepareDataDir(tmp);
  const [, database] = openDatabase(dataDir?.databaseFile ?? "");
  if (!dataDir || !database) throw new Error("setup failed");
  await migrateDatabase(database, { backupsDir: dataDir.backupsDir });

  const migrationsDir = path.join(tmp, "migrations");
  cpSync(MIGRATIONS_DIR, migrationsDir, { recursive: true });
  const journalFile = path.join(migrationsDir, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalFile, "utf8")) as { entries: Array<unknown> };
  journal.entries.push({ breakpoints: true, idx: MIGRATIONS, tag: "extra", version: "6", when: Date.now() + 1000 });
  writeFileSync(journalFile, JSON.stringify(journal));
  writeFileSync(path.join(migrationsDir, "extra.sql"), "create table extra (id integer);");

  const [error, result] = await migrateDatabase(database, { backupsDir: dataDir.backupsDir, migrationsDir });
  database.sqlite.close();

  expect(error).toBeNull();
  expect(result?.applied).toBe(MIGRATIONS + 1);
  expect(backups(tmp)).toEqual([expect.stringContaining(`${BackupKind.PRE_MIGRATION}-`)]);
  const copy = new Database(result?.backupFile ?? "", { readonly: true });
  expect(copy.prepare("select 1 from sqlite_master where name = 'extra'").get()).toBeUndefined();
  copy.close();
});

test("returns an error when the data folder cannot be created", async () => {
  const blocker = path.join(tmp, "file");
  writeFileSync(blocker, "");

  const [error] = await openStorage(path.join(blocker, "home"));

  expect(error?.message).toBe("Data directory failed");
});
