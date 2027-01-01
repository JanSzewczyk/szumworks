import { mkdirSync } from "node:fs";
import path from "node:path";

import { categorizeServiceError, type Result } from "@szumworks/shared/lib/service-error";

export type DataDir = {
  root: string;
  databaseFile: string;
  backupsDir: string;
  transcriptsDir: string;
  worktreesDir: string;
};

export function prepareDataDir(root: string): Result<DataDir> {
  try {
    const backupsDir = path.join(root, "backups");
    mkdirSync(backupsDir, { mode: 0o700, recursive: true });
    const worktreesDir = path.join(root, "worktrees");
    const transcriptsDir = path.join(root, "transcripts");
    return [null, { backupsDir, databaseFile: path.join(root, "szumworks.db"), root, transcriptsDir, worktreesDir }];
  } catch (error) {
    return [categorizeServiceError(error, "Data directory"), null];
  }
}
