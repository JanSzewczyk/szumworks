import { z } from "zod";

export const SystemStatusSchema = z.object({
  databaseFile: z.string(),
  dataDir: z.string(),
  lastBackupAt: z.iso.datetime().nullable(),
  migrationsApplied: z.number().int().nonnegative()
});

export type SystemStatus = z.infer<typeof SystemStatusSchema>;
