import { getLogger } from "@logtape/logtape";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { SystemStatus } from "@szumworks/shared/schemas/system-status";

import { ensureDailyBackup, findLastBackupTime } from "#db/backup";
import { type AppDatabase, openDatabase } from "#db/client";
import { migrateDatabase } from "#db/migrate";
import { prepareDataDir } from "#system/data-dir";

const log = getLogger(["app", "system", "storage"]);

const BACKUP_CHECK_INTERVAL_MS = 60 * 60 * 1000;

export type Storage = {
  database: AppDatabase;
  /** What sessions of runs said, one file per step. */
  transcriptsDir: string;
  worktreesDir: string;
  status(): Result<SystemStatus>;
  backupIfDue(): Promise<void>;
  close(): void;
};

export async function openStorage(root: string): Promise<Result<Storage>> {
  const [dirError, dataDir] = prepareDataDir(root);
  if (dirError) return [dirError, null];

  const [openError, database] = openDatabase(dataDir.databaseFile);
  if (openError) return [openError, null];

  const [migrateError, migration] = await migrateDatabase(database, { backupsDir: dataDir.backupsDir });
  if (migrateError) {
    database.sqlite.close();
    return [migrateError, null];
  }

  const { sqlite } = database;
  const { backupsDir, databaseFile } = dataDir;

  /** A missed backup is logged and retried; it must not stop the app. */
  async function backupIfDue(): Promise<void> {
    const [error, backup] = await ensureDailyBackup(sqlite, backupsDir);
    if (error) log.error("Daily backup failed", { error });
    else if (backup.created) log.info("Daily backup written", { file: backup.file });
  }

  await backupIfDue();
  /** Checked hourly, not every 24 h: timers do not run while the Mac sleeps. */
  const timer = setInterval(() => void backupIfDue(), BACKUP_CHECK_INTERVAL_MS);
  timer.unref();

  return [
    null,
    {
      backupIfDue,
      close() {
        clearInterval(timer);
        sqlite.close();
      },
      database,
      status() {
        const [error, lastBackup] = findLastBackupTime(backupsDir);
        if (error) return [error, null];
        return [
          null,
          {
            databaseFile,
            dataDir: root,
            lastBackupAt: lastBackup?.toISOString() ?? null,
            migrationsApplied: migration.applied
          }
        ];
      },
      transcriptsDir: dataDir.transcriptsDir,
      worktreesDir: dataDir.worktreesDir
    }
  ];
}
