import { homedir } from "node:os";
import path from "node:path";

import { DEFAULT_SERVER_PORT } from "@szumworks/shared";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
  server: {
    SZUMWORKS_HOME: z
      .string()
      .default(path.join(homedir(), ".szumworks"))
      .transform((value) => path.resolve(value)),
    /** Where Claude Code keeps the user's agents, skills and the list of plugin marketplaces. */
    SZUMWORKS_CLAUDE_DIR: z
      .string()
      .default(path.join(homedir(), ".claude"))
      .transform((value) => path.resolve(value)),
    SZUMWORKS_PORT: z.coerce.number().int().min(1).max(65_535).default(DEFAULT_SERVER_PORT),
    SZUMWORKS_DEV: z.stringbool().default(false),
    LOG_LEVEL: z.enum(["debug", "info", "warning", "error"]).default("info")
  },
  runtimeEnv: process.env,
  emptyStringAsUndefined: true,
  skipValidation: !!process.env.SKIP_ENV_VALIDATION
});
