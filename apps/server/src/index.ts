import "./i18n.ts";

import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import { serve } from "@hono/node-server";
import { getLogger } from "@logtape/logtape";
import { DEV_WEB_PORT } from "@szumworks/shared";
import { Hono } from "hono";

import { ghGraphql } from "./board/client.ts";
import { createGithubBoard } from "./board/github-board.ts";
import { createTaskRepository } from "./board/repository.ts";
import { taskRoutes } from "./board/routes.ts";
import { type BoardSync, createBoardSync } from "./board/sync.ts";
import { readAgentCatalog } from "./catalog/agents.ts";
import { createGateRunner } from "./catalog/gate.ts";
import { createCatalogRepository } from "./catalog/repository.ts";
import { catalogRoutes } from "./catalog/routes.ts";
import { env } from "./env.ts";
import { createApp } from "./http/app.ts";
import { browserLanguage } from "./http/browser-language.ts";
import { configureLogging } from "./lib/logging.ts";
import { gh } from "./scheduler/github.ts";
import { createProbes } from "./scheduler/probes.ts";
import { checkRoutes } from "./scheduler/routes.ts";
import { createScheduler } from "./scheduler/scheduler.ts";
import { accountRoutes } from "./system/account-routes.ts";
import { createClaudeCli } from "./system/claude-cli.ts";
import { createClaudeUsageReader } from "./system/claude-usage.ts";
import { createIdentityReader } from "./system/identity.ts";
import { createLanguageStore } from "./system/language.ts";
import { languageRoutes } from "./system/language-routes.ts";
import { openStorage } from "./system/storage.ts";
import { createTeamRepository } from "./team/repository.ts";
import { teamRoutes } from "./team/routes.ts";

/** Loopback only: agents and repository data must not be reachable from the network. */
const HOSTNAME = "127.0.0.1";

configureLogging({ isDev: env.SZUMWORKS_DEV, level: env.LOG_LEVEL });
const log = getLogger(["app", "server"]);

const [error, storage] = await openStorage(env.SZUMWORKS_HOME);
if (error) {
  log.fatal("Open storage failed", { dataDir: env.SZUMWORKS_HOME, error });
  process.exit(1);
}

/** Before anything writes a text: checks start as soon as the server listens. */
const language = createLanguageStore(storage.database);
const [languageError] = language.load();
if (languageError) log.warn("Read language failed", { error: languageError });

const repository = createCatalogRepository(storage.database);
const gate = createGateRunner({ repository, worktreesDir: storage.worktreesDir });

const team = createTeamRepository(storage.database);

function agentCatalog() {
  const [listError, list] = repository.list();
  if (listError) log.warn("Read projects for the agent catalog failed", { error: listError });
  return readAgentCatalog({ claudeDir: env.SZUMWORKS_CLAUDE_DIR, projects: list ?? [] });
}

/** Changes when a plugin, agent or skill appears or disappears. */
function catalogFingerprint(): string {
  const { entries } = agentCatalog();
  const names = entries.map((entry) => `${entry.kind}:${entry.name}:${entry.projectId ?? ""}`).sort();
  return createHash("sha256").update(names.join("\n")).digest("hex");
}

let board: BoardSync | undefined;
const tasks = createTaskRepository(
  storage.database,
  () => new Date(),
  () => board?.request()
);
board = createBoardSync({
  client: createGithubBoard(ghGraphql),
  database: storage.database,
  repository,
  tasks,
  title: env.SZUMWORKS_BOARD_TITLE
});
const scheduler = createScheduler({
  catalogFingerprint,
  database: storage.database,
  probes: createProbes({ catalog: agentCatalog, gate, gh, repository, team }),
  published: board.published,
  repository,
  tasks
});

const routes = new Hono()
  .use("/api/*", browserLanguage(language))
  .route(
    "/",
    catalogRoutes({
      gate,
      /** The project is saved either way; the team page offers the proposal again. */
      onProjectCreated(project) {
        const [profilesError, profiles] = repository.profiles();
        const [teamError] = profilesError ? [profilesError] : team.propose(project, profiles, agentCatalog());
        if (teamError) log.warn("Propose team failed", { error: teamError, projectId: project.id });
        /** Links the new repository to the board. */
        board?.request();
      },
      repository
    })
  )
  .route("/", teamRoutes({ catalog: agentCatalog, repository, team }))
  .route("/", taskRoutes({ board, tasks }))
  .route("/", checkRoutes({ scheduler }))
  .route("/", languageRoutes({ language }))
  .route(
    "/",
    accountRoutes({
      claudeUsage: createClaudeUsageReader({ claude: createClaudeCli({ cwd: env.SZUMWORKS_HOME }) }),
      identity: createIdentityReader({ gh })
    })
  );

const app = createApp({
  ports: env.SZUMWORKS_DEV ? [env.SZUMWORKS_PORT, DEV_WEB_PORT] : [env.SZUMWORKS_PORT],
  routes,
  status: () => storage.status(),
  webDir: fileURLToPath(new URL("../../web/dist", import.meta.url))
});

const server = serve({ fetch: app.fetch, hostname: HOSTNAME, port: env.SZUMWORKS_PORT }, ({ port }) => {
  log.info("Server listening", { dataDir: env.SZUMWORKS_HOME, url: `http://${HOSTNAME}:${port}` });
  /** After listening, so a second instance that cannot start never touches the first one's runs. */
  void gate
    .recover()
    .catch((recoverError: unknown) => log.error("Recover gate runs failed", { error: recoverError }))
    /** After recovery, so a scheduled gate never meets the leftovers of a crash. */
    .then(() => {
      scheduler.start();
      board.start();
    });
});

server.on("error", (serverError) => {
  log.fatal("Server failed", { error: serverError, port: env.SZUMWORKS_PORT });
  storage.close();
  process.exit(1);
});

const closeStorage = storage.close;

async function shutdown(): Promise<void> {
  scheduler.stop();
  board?.stop();
  await gate.stop();
  await scheduler.idle();
  await board?.idle();
  closeStorage();
  process.exit(0);
}

process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
