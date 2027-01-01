import { homedir } from "node:os";
import path from "node:path";

import { DEFAULT_SERVER_PORT } from "@szumworks/shared/constants/api";
import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
  emptyStringAsUndefined: true,
  runtimeEnv: process.env,
  server: {
    LOG_LEVEL: z.enum(["debug", "info", "warning", "error"]).default("info"),
    /** Title of the board on GitHub when the app creates it; a trial run names its own. */
    SZUMWORKS_BOARD_TITLE: z.string().default("Szumworks"),
    /** Where Claude Code keeps the user's agents, skills and the list of plugin marketplaces. */
    SZUMWORKS_CLAUDE_DIR: z
      .string()
      .default(path.join(homedir(), ".claude"))
      .transform((value) => path.resolve(value)),
    SZUMWORKS_DEV: z.stringbool().default(false),
    SZUMWORKS_HOME: z
      .string()
      .default(path.join(homedir(), ".szumworks"))
      .transform((value) => path.resolve(value)),
    SZUMWORKS_PORT: z.coerce.number().int().min(1).max(65_535).default(DEFAULT_SERVER_PORT)
  },
  skipValidation: !!process.env.SKIP_ENV_VALIDATION
});
