import { categorizeServiceError, type Result } from "@szumworks/shared";
import Database from "better-sqlite3";
import { type BetterSQLite3Database, drizzle } from "drizzle-orm/better-sqlite3";

import * as schema from "./schema.ts";

export type AppDatabase = {
  sqlite: Database.Database;
  orm: BetterSQLite3Database<typeof schema>;
};

export function openDatabase(file: string): Result<AppDatabase> {
  try {
    const sqlite = new Database(file);
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    sqlite.pragma("busy_timeout = 5000");
    return [null, { sqlite, orm: drizzle({ client: sqlite, schema }) }];
  } catch (error) {
    return [categorizeServiceError(error, "Database"), null];
  }
}
