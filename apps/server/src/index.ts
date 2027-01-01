import { fileURLToPath } from "node:url";

import { serve } from "@hono/node-server";
import { getLogger } from "@logtape/logtape";
import { DEV_WEB_PORT } from "@szumworks/shared";

import { env } from "./env.ts";
import { createApp } from "./http/app.ts";
import { configureLogging } from "./lib/logging.ts";
import { openStorage } from "./system/storage.ts";

/** Loopback only: agents and repository data must not be reachable from the network. */
const HOSTNAME = "127.0.0.1";

configureLogging({ isDev: env.SZUMWORKS_DEV, level: env.LOG_LEVEL });
const log = getLogger(["app", "server"]);

const [error, storage] = await openStorage(env.SZUMWORKS_HOME);
if (error) {
  log.fatal("Open storage failed", { error, dataDir: env.SZUMWORKS_HOME });
  process.exit(1);
}

const app = createApp({
  ports: env.SZUMWORKS_DEV ? [env.SZUMWORKS_PORT, DEV_WEB_PORT] : [env.SZUMWORKS_PORT],
  webDir: fileURLToPath(new URL("../../web/dist", import.meta.url)),
  status: () => storage.status()
});

const server = serve({ fetch: app.fetch, hostname: HOSTNAME, port: env.SZUMWORKS_PORT }, ({ port }) => {
  log.info("Server listening", { url: `http://${HOSTNAME}:${port}`, dataDir: env.SZUMWORKS_HOME });
});

server.on("error", (serverError) => {
  log.fatal("Server failed", { error: serverError, port: env.SZUMWORKS_PORT });
  storage.close();
  process.exit(1);
});

const closeStorage = storage.close;

function shutdown(): void {
  closeStorage();
  process.exit(0);
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
