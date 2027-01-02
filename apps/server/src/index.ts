import "#i18n";

import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import { serve } from "@hono/node-server";
import { getLogger } from "@logtape/logtape";
import { DEV_WEB_PORT } from "@szumworks/shared/constants/api";
import { RoutineKind } from "@szumworks/shared/types/routine";
import { Hono } from "hono";

import { createClaudeAgent } from "#adapters/claude-agent";
import { createCodeHost } from "#adapters/code-host";
import { secretFolders } from "#adapters/command-sandbox";
import { createProcessRegistry } from "#adapters/processes";
import { createAutonomy } from "#autonomy/autonomy";
import { autonomyRoutes } from "#autonomy/routes";
import { ghGraphql } from "#board/client";
import { createGithubBoard } from "#board/github-board";
import { createTaskRepository } from "#board/repository";
import { taskRoutes } from "#board/routes";
import { type BoardSync, createBoardSync } from "#board/sync";
import { createActivity } from "#catalog/activity";
import { activityRoutes } from "#catalog/activity-routes";
import { readAgentCatalog } from "#catalog/agents";
import { folderRoutes } from "#catalog/folder-routes";
import { createFolders } from "#catalog/folders";
import { createGateRunner } from "#catalog/gate";
import { createCatalogRepository } from "#catalog/repository";
import { createRepositoryDetails } from "#catalog/repository-details";
import { catalogRoutes } from "#catalog/routes";
import { createScanner } from "#catalog/scanner";
import { createContainers } from "#container/containers";
import { containerRoutes } from "#container/routes";
import { createDiscoveryRepository } from "#discovery/repository";
import { discoveryRoutes } from "#discovery/routes";
import { createEngine } from "#engine/engine";
import { emptyConfigDir } from "#engine/environment";
import { createRunRepository } from "#engine/repository";
import { runRoutes } from "#engine/routes";
import { env } from "#env";
import { openEvaluations } from "#evals/evaluations";
import { evaluationRoutes } from "#evals/routes";
import { createFlowRepository } from "#flows/repository";
import { flowRoutes } from "#flows/routes";
import { createForeman } from "#foreman/foreman";
import { createRoutineRepository } from "#foreman/repository";
import { factoryRoutes } from "#foreman/routes";
import { createFactorySettings } from "#foreman/settings";
import { createApp } from "#http/app";
import { browserLanguage } from "#http/browser-language";
import { configureLogging } from "#lib/logging";
import { gh } from "#scheduler/github";
import { createProbes } from "#scheduler/probes";
import { checkRoutes } from "#scheduler/routes";
import { createScheduler } from "#scheduler/scheduler";
import { createSpecRepository } from "#specs/repository";
import { createOutcomes } from "#statistics/outcomes";
import { statisticsRoutes } from "#statistics/routes";
import { accountRoutes } from "#system/account-routes";
import { createClaudeCli } from "#system/claude-cli";
import { createClaudeUsageReader } from "#system/claude-usage";
import { createIdentityReader } from "#system/identity";
import { createLanguageStore } from "#system/language";
import { languageRoutes } from "#system/language-routes";
import { openStorage } from "#system/storage";
import { createTeamRepository } from "#team/repository";
import { teamRoutes } from "#team/routes";
import { createWorkOrder } from "#work/order";
import { workRoutes } from "#work/routes";
import { createWork } from "#work/work";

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
const processes = createProcessRegistry(storage.database, { dataDir: env.SZUMWORKS_HOME });
const gate = createGateRunner({ processes, repository, worktreesDir: storage.worktreesDir });

const team = createTeamRepository(storage.database);

function agentCatalog() {
  const [listError, list] = repository.list();
  if (listError) log.warn("Read projects for the agent catalog failed", { error: listError });
  return readAgentCatalog({ claudeDir: env.SZUMWORKS_CLAUDE_DIR, projects: list ?? [] });
}

/** Before listening, so the first page already shows them. Without them the team still works. */
const [builtinsError] = team.ensureBuiltins(agentCatalog);
if (builtinsError) log.warn("Create built-in agents failed", { error: builtinsError });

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
  () => {
    order.forgetGone();
    board?.request();
  }
);
board = createBoardSync({
  client: createGithubBoard(ghGraphql),
  database: storage.database,
  repository,
  tasks,
  title: env.SZUMWORKS_BOARD_TITLE
});
const runs = createRunRepository(storage.database);
const factory = createFactorySettings(storage.database);
const routines = createRoutineRepository(storage.database, { tasks });
const order = createWorkOrder(storage.database, { routines, tasks });
const discovery = createDiscoveryRepository(storage.database, {
  closed: () => [env.SZUMWORKS_HOME, ...secretFolders()],
  projects: repository,
  routines,
  tasks
});
const specs = createSpecRepository(storage.database);
const codeHost = createCodeHost({ gh });
const agents = createClaudeAgent({ processes });
const scanner = createScanner({
  agents,
  claudeDir: env.SZUMWORKS_CLAUDE_DIR,
  dataDir: env.SZUMWORKS_HOME,
  transcriptsDir: storage.transcriptsDir,
  worktreesDir: storage.worktreesDir
});
const flows = createFlowRepository(storage.database);
const autonomy = createAutonomy({
  codeHost,
  database: storage.database,
  factory,
  gh,
  projects: repository,
  refresh: (runIds) => outcomes.refresh(runIds),
  runs,
  tasks
});
const outcomes = createOutcomes({
  codeHost,
  database: storage.database,
  onKnown: autonomy.learned,
  projects: repository,
  runs
});
const containers = createContainers({
  database: storage.database,
  dataDir: env.SZUMWORKS_HOME,
  emptyDir: emptyConfigDir(env.SZUMWORKS_HOME)
});
const engine = createEngine({
  agents,
  autonomy,
  catalog: agentCatalog,
  claudeDir: env.SZUMWORKS_CLAUDE_DIR,
  codeHost,
  containers,
  dataDir: env.SZUMWORKS_HOME,
  discovery,
  factory,
  flows,
  gh,
  port: env.SZUMWORKS_PORT,
  processes,
  projects: repository,
  routines,
  runs,
  specs,
  tasks,
  team,
  transcriptsDir: storage.transcriptsDir,
  worktreesDir: storage.worktreesDir
});
const [evaluationsError, evaluations] = await openEvaluations({
  agents,
  catalog: agentCatalog,
  claudeDir: env.SZUMWORKS_CLAUDE_DIR,
  database: storage.database,
  dataDir: env.SZUMWORKS_HOME,
  engine,
  factory,
  flows,
  port: env.SZUMWORKS_PORT,
  processes,
  projects: repository,
  runs,
  specs,
  tasks,
  team,
  transcriptsDir: storage.transcriptsDir
});
if (evaluationsError) {
  log.fatal("Open evaluations failed", { error: evaluationsError });
  process.exit(1);
}
const foreman = createForeman({
  containers,
  engine,
  factory,
  memberFits: team.fits,
  order,
  projects: repository,
  routines,
  runs,
  tasks
});
const scheduler = createScheduler({
  catalogFingerprint,
  database: storage.database,
  enrichments: routines,
  order,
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
        const [teamError] = team.propose(project, agentCatalog());
        if (teamError) log.warn("Propose team failed", { error: teamError, projectId: project.id });
        /** Links the new repository to the board. */
        board?.request();
      },
      repository,
      scanner
    })
  )
  .route(
    "/",
    teamRoutes({
      catalog: agentCatalog,
      onHunterAdded({ id, projectId }) {
        const { enabled, intervalDays } = routines.find(projectId, RoutineKind.DISCOVERY);
        routines.configure(projectId, RoutineKind.DISCOVERY, { enabled, intervalDays, memberId: id });
      },
      repository,
      team
    })
  )
  .route(
    "/",
    activityRoutes({
      activity: createActivity({ database: storage.database, repository }),
      details: createRepositoryDetails({ gh }),
      repository
    })
  )
  .route("/", folderRoutes({ folders: createFolders({ database: storage.database, projects: repository }) }))
  .route("/", taskRoutes({ board, tasks }))
  .route("/", runRoutes({ engine, runs }))
  .route("/", statisticsRoutes({ database: storage.database, outcomes }))
  .route("/", evaluationRoutes({ evaluations }))
  .route("/", factoryRoutes({ foreman }))
  .route("/", flowRoutes({ flows }))
  .route("/", autonomyRoutes({ autonomy }))
  .route("/", discoveryRoutes({ discovery }))
  .route("/", containerRoutes({ containers }))
  .route("/", checkRoutes({ scheduler }))
  .route(
    "/",
    workRoutes({ work: createWork({ engine, foreman, order, projects: repository, routines, scheduler, tasks }) })
  )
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
  void processes
    .reap()
    .catch((reapError: unknown) => log.error("Stop leftover processes failed", { error: reapError }))
    .then(() => gate.recover())
    .catch((recoverError: unknown) => log.error("Recover gate runs failed", { error: recoverError }))
    .then(() => scanner.recover())
    .catch((recoverError: unknown) => log.error("Remove leftover scans failed", { error: recoverError }))
    /** After recovery, so a scheduled gate never meets the leftovers of a crash. */
    .then(() => {
      scheduler.start();
      board.start();
      /** Before any run goes on: takes away the containers a crash left. Without Docker there are none to take. */
      return containers.check();
    })
    .then((problem) => {
      if (problem !== null) log.info("Docker is not available", { problem });
      return engine.recover();
    })
    /** Last, so the limits already count the runs the previous server left. */
    .then(() => {
      foreman.start();
      outcomes.start();
      return evaluations.recover();
    })
    .catch((recoverError: unknown) => log.error("Recover runs failed", { error: recoverError }));
});

server.on("error", (serverError) => {
  log.fatal("Server failed", { error: serverError, port: env.SZUMWORKS_PORT });
  storage.close();
  process.exit(1);
});

const closeStorage = storage.close;
const closeEvaluations = evaluations.close;

async function shutdown(): Promise<void> {
  scheduler.stop();
  board?.stop();
  foreman.stop();
  outcomes.stop();
  await Promise.all([gate.stop(), scanner.stop(), engine.close(), closeEvaluations()]);
  await foreman.idle();
  await outcomes.idle();
  await scheduler.idle();
  await board?.idle();
  closeStorage();
  process.exit(0);
}

process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
