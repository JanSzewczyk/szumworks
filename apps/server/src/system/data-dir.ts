import { mkdirSync } from "node:fs";
import path from "node:path";

import { categorizeServiceError, type Result } from "@szumworks/shared";

export type DataDir = {
  root: string;
  databaseFile: string;
  backupsDir: string;
  worktreesDir: string;
};

export function prepareDataDir(root: string): Result<DataDir> {
  try {
    const backupsDir = path.join(root, "backups");
    mkdirSync(backupsDir, { recursive: true, mode: 0o700 });
    const worktreesDir = path.join(root, "worktrees");
    return [null, { root, backupsDir, worktreesDir, databaseFile: path.join(root, "szumworks.db") }];
  } catch (error) {
    return [categorizeServiceError(error, "Data directory"), null];
  }
}
