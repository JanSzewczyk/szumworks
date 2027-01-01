import { z } from "zod";

export const SystemStatusSchema = z.object({
  dataDir: z.string(),
  databaseFile: z.string(),
  migrationsApplied: z.number().int().nonnegative(),
  lastBackupAt: z.iso.datetime().nullable()
});

export type SystemStatus = z.infer<typeof SystemStatusSchema>;
