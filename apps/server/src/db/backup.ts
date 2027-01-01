import { existsSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import path from "node:path";

import { categorizeServiceError, type Result } from "@szumworks/shared/lib/service-error";
import type Database from "better-sqlite3";

export const BackupKind = {
  DAILY: "daily",
  PRE_MIGRATION: "pre-migration"
} as const;

export type BackupKind = (typeof BackupKind)[keyof typeof BackupKind];

const KEEP: Record<BackupKind, number> = {
  [BackupKind.DAILY]: 14,
  [BackupKind.PRE_MIGRATION]: 5
};

function localDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function listBackups(backupsDir: string, kind: BackupKind): Array<string> {
  return readdirSync(backupsDir)
    .filter((name) => name.startsWith(`${kind}-`) && name.endsWith(".db"))
    .sort();
}

/** Uses SQLite's backup API: a plain file copy of a WAL database can be inconsistent. */
async function writeBackup(sqlite: Database.Database, target: string): Promise<void> {
  const partial = `${target}.partial`;
  rmSync(partial, { force: true });
  await sqlite.backup(partial);
  renameSync(partial, target);
}

function prune(backupsDir: string, kind: BackupKind): void {
  for (const name of listBackups(backupsDir, kind).slice(0, -KEEP[kind])) {
    rmSync(path.join(backupsDir, name), { force: true });
  }
}

export async function ensureDailyBackup(
  sqlite: Database.Database,
  backupsDir: string,
  now: Date = new Date()
): Promise<Result<{ file: string; created: boolean }>> {
  try {
    const file = path.join(backupsDir, `${BackupKind.DAILY}-${localDay(now)}.db`);
    if (existsSync(file)) return [null, { created: false, file }];
    await writeBackup(sqlite, file);
    prune(backupsDir, BackupKind.DAILY);
    return [null, { created: true, file }];
  } catch (error) {
    return [categorizeServiceError(error, "Daily backup"), null];
  }
}

export async function createPreMigrationBackup(
  sqlite: Database.Database,
  backupsDir: string,
  now: Date = new Date()
): Promise<Result<string>> {
  try {
    const stamp = now.toISOString().replaceAll(":", "-");
    const file = path.join(backupsDir, `${BackupKind.PRE_MIGRATION}-${stamp}.db`);
    await writeBackup(sqlite, file);
    prune(backupsDir, BackupKind.PRE_MIGRATION);
    return [null, file];
  } catch (error) {
    return [categorizeServiceError(error, "Pre-migration backup"), null];
  }
}

export function findLastBackupTime(backupsDir: string): Result<Date | null> {
  try {
    const times = Object.values(BackupKind)
      .flatMap((kind) => listBackups(backupsDir, kind))
      .map((name) => statSync(path.join(backupsDir, name)).mtimeMs);
    return [null, times.length > 0 ? new Date(Math.max(...times)) : null];
  } catch (error) {
    return [categorizeServiceError(error, "Backup listing"), null];
  }
}
