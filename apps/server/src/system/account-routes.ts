import { ApiPath } from "@szumworks/shared/constants/api";
import { Hono } from "hono";

import type { ClaudeUsageReader } from "#system/claude-usage";
import type { IdentityReader } from "#system/identity";

type AccountRoutesOptions = {
  claudeUsage: ClaudeUsageReader;
  identity: IdentityReader;
};

/** Neither route reports a failure as an error: every page shows these, and works without them. */
export function accountRoutes({ claudeUsage, identity }: AccountRoutesOptions): Hono {
  const app = new Hono();

  app.get(ApiPath.IDENTITY, async (c) => c.json(await identity.read()));

  app.get(ApiPath.CLAUDE_USAGE, async (c) =>
    c.json(await claudeUsage.read({ refresh: c.req.query("refresh") === "1" }))
  );

  return app;
}
