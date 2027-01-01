import { fileURLToPath } from "node:url";

import { serve } from "@hono/node-server";
import { getLogger } from "@logtape/logtape";
import { DEV_WEB_PORT } from "@szumworks/shared";
import { Hono } from "hono";

import { readAgentCatalog } from "./catalog/agents.ts";
import { createGateRunner } from "./catalog/gate.ts";
import { createCatalogRepository } from "./catalog/repository.ts";
import { catalogRoutes } from "./catalog/routes.ts";
import { env } from "./env.ts";
import { createApp } from "./http/app.ts";
import { configureLogging } from "./lib/logging.ts";
import { openStorage } from "./system/storage.ts";
import { createTeamRepository } from "./team/repository.ts";
import { teamRoutes } from "./team/routes.ts";

/** Loopback only: agents and repository data must not be reachable from the network. */
const HOSTNAME = "127.0.0.1";

configureLogging({ isDev: env.SZUMWORKS_DEV, level: env.LOG_LEVEL });
const log = getLogger(["app", "server"]);

const [error, storage] = await openStorage(env.SZUMWORKS_HOME);
if (error) {
  log.fatal("Open storage failed", { error, dataDir: env.SZUMWORKS_HOME });
  process.exit(1);
}

const repository = createCatalogRepository(storage.database);
const gate = createGateRunner({ repository, worktreesDir: storage.worktreesDir });

const team = createTeamRepository(storage.database);

function agentCatalog() {
  const [listError, list] = repository.list();
  if (listError) log.warn("Read projects for the agent catalog failed", { error: listError });
  return readAgentCatalog({ claudeDir: env.SZUMWORKS_CLAUDE_DIR, projects: list ?? [] });
}

const routes = new Hono()
  .route(
    "/",
    catalogRoutes({
      repository,
      gate,
      /** The project is saved either way; the team page offers the proposal again. */
      onProjectCreated(project) {
        const [profilesError, profiles] = repository.profiles();
        const [teamError] = profilesError ? [profilesError] : team.propose(project, profiles, agentCatalog());
        if (teamError) log.warn("Propose team failed", { error: teamError, projectId: project.id });
      }
    })
  )
  .route("/", teamRoutes({ repository, team, catalog: agentCatalog }));

const app = createApp({
  routes,
  ports: env.SZUMWORKS_DEV ? [env.SZUMWORKS_PORT, DEV_WEB_PORT] : [env.SZUMWORKS_PORT],
  webDir: fileURLToPath(new URL("../../web/dist", import.meta.url)),
  status: () => storage.status()
});

const server = serve({ fetch: app.fetch, hostname: HOSTNAME, port: env.SZUMWORKS_PORT }, ({ port }) => {
  log.info("Server listening", { url: `http://${HOSTNAME}:${port}`, dataDir: env.SZUMWORKS_HOME });
  /** After listening, so a second instance that cannot start never touches the first one's runs. */
  void gate.recover().catch((recoverError: unknown) => log.error("Recover gate runs failed", { error: recoverError }));
});

server.on("error", (serverError) => {
  log.fatal("Server failed", { error: serverError, port: env.SZUMWORKS_PORT });
  storage.close();
  process.exit(1);
});

const closeStorage = storage.close;

async function shutdown(): Promise<void> {
  await gate.stop();
  closeStorage();
  process.exit(0);
}

process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
