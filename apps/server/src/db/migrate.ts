import { fileURLToPath } from "node:url";

import { categorizeServiceError, type Result } from "@szumworks/shared/lib/service-error";
import type Database from "better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";

import { createPreMigrationBackup } from "#db/backup";
import type { AppDatabase } from "#db/client";

export const MIGRATIONS_DIR = fileURLToPath(new URL("../../drizzle", import.meta.url));

const MIGRATIONS_TABLE = "__drizzle_migrations";

/** Timestamps of the migrations already applied; empty for a new database. */
function appliedMigrations(sqlite: Database.Database): Array<number> {
  const table = sqlite.prepare("select 1 from sqlite_master where type = 'table' and name = ?").get(MIGRATIONS_TABLE);
  if (!table) return [];
  return sqlite.prepare(`select created_at from ${MIGRATIONS_TABLE}`).pluck().all().map(Number);
}

export async function migrateDatabase(
  { sqlite, orm }: AppDatabase,
  options: { backupsDir: string; migrationsDir?: string }
): Promise<Result<{ applied: number; backupFile: string | null }>> {
  try {
    const migrationsFolder = options.migrationsDir ?? MIGRATIONS_DIR;
    const applied = appliedMigrations(sqlite);
    const lastApplied = Math.max(0, ...applied);
    const hasPending = readMigrationFiles({ migrationsFolder }).some((file) => file.folderMillis > lastApplied);

    let backupFile: string | null = null;
    if (hasPending && applied.length > 0) {
      const [error, file] = await createPreMigrationBackup(sqlite, options.backupsDir);
      if (error) return [error, null];
      backupFile = file;
    }

    migrate(orm, { migrationsFolder });
    return [null, { applied: appliedMigrations(sqlite).length, backupFile }];
  } catch (error) {
    return [categorizeServiceError(error, "Migration"), null];
  }
}
