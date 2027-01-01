import { randomUUID } from "node:crypto";

import { serveStatic } from "@hono/node-server/serve-static";
import { getLogger, withContext } from "@logtape/logtape";
import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { SystemStatus } from "@szumworks/shared/schemas/system-status";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";

import { hostGuard, originGuard } from "#http/guard";

const log = getLogger(["app", "http"]);

export type AppOptions = {
  /** Ports the UI is served from: the server's own and, in development, Vite's. */
  ports: ReadonlyArray<number>;
  /** Folder with the built UI. */
  webDir: string;
  status(): Result<SystemStatus>;
  /** API routes of the application's features. */
  routes?: Hono;
};

export function createApp({ ports, webDir, status, routes }: AppOptions): Hono {
  const app = new Hono();

  app.use(async (_c, next) => {
    await withContext({ requestId: randomUUID() }, next);
  });
  /** No page may frame the UI: clicks inside a frame would pass the origin checks. */
  app.use(secureHeaders({ contentSecurityPolicy: { frameAncestors: ["'none'"] }, xFrameOptions: "DENY" }));
  app.use(hostGuard(ports));
  app.use("/api/*", originGuard(ports));

  app.get(ApiPath.SYSTEM_STATUS, (c) => {
    const [error, data] = status();
    if (error) {
      log.error("Read system status failed", { error, errorCode: error.code, isRetryable: error.isRetryable });
      return c.json({ error: error.code }, 500);
    }
    return c.json(data);
  });
  if (routes) app.route("/", routes);
  app.all("/api/*", (c) => c.json({ error: "not-found" }, 404));

  app.use(serveStatic({ root: webDir }));
  /** Client-side routes such as /projects load the same page. */
  app.get("*", serveStatic({ path: "index.html", root: webDir }));

  return app;
}
