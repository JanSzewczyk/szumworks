import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { getLogger } from "@logtape/logtape";
import { DEFAULT_CONTAINER_SETTINGS } from "@szumworks/shared/constants/container";
import { categorizeServiceError, type Result } from "@szumworks/shared/lib/service-error";
import {
  type ContainerSettings,
  ContainerSettingsSchema,
  type ContainerState
} from "@szumworks/shared/schemas/container";
import { isUnattended } from "@szumworks/shared/utils/container";
import i18next from "i18next";
import { type CommandOptions, type CommandResult, runCommand } from "#catalog/command";
import { type Docker, openDocker } from "#container/docker";
import { GATEWAY_PORT, GATEWAY_READY } from "#container/gateway";
import type { AppDatabase } from "#db/client";
import { createSettingsStore } from "#system/settings-store";

const log = getLogger(["app", "container"]);

const SETTINGS_KEY = "container";

/** Docker's official image of Node, which also has git, Python and a compiler. The digest is what is run. */
export const IMAGE = "node:26-bookworm@sha256:46b1474ea201f33d5e7e48161021d9951de265d886ec0e638ebfb430ac3e84be";

/** The first engine whose inner networks have no address of the host in them. */
const MIN_ENGINE = 28;

const PULL_MS = 20 * 60_000;
const START_MS = 60_000;
const GATEWAY_TRIES = 40;
const REMOVE_TRIES = 3;

const PREFIX = "szumworks-";
const HOME_LABEL = "szumworks.home";
const RUN_LABEL = "szumworks.run";

/** What every container is started with: no rights, nothing to write outside the checkout and a temporary folder. */
const CONFINED = [
  "--rm",
  "--init",
  "--read-only",
  "--tmpfs=/tmp:exec,mode=1777",
  "--cap-drop=ALL",
  "--security-opt=no-new-privileges",
  "--pids-limit=2048",
  "--memory=4g",
  "--log-driver=json-file"
];

/** Variables of the program `docker` itself. A project's one of the same name stays outside. */
const DOCKER_VARIABLE = /^(DOCKER_\w*|HOME|PATH)$/;

/** Docker, and not the command in the container, has failed. */
export class ContainerError extends Error {
  constructor(reason: string) {
    super(i18next.t("errors:containerMissing", { reason }));
    this.name = "ContainerError";
  }
}

export type BoxOptions = {
  runId: string;
  /** The checkout, the only folder of this computer a command sees. */
  folder: string;
};

type BoxCommand = Pick<CommandOptions, "cwd" | "processes" | "signal" | "timeoutMs"> & {
  /** Variables of the command, all of them. Nothing of the server's own environment comes along. */
  env: Record<string, string>;
  /** Files it may read besides the checkout. */
  files?: ReadonlyArray<string>;
};

/** Where the commands of one step run. Each has a container of its own, and all have the same network. */
export type Box = {
  run(command: string, options: BoxCommand): Promise<CommandResult>;
  /** Takes away whatever is left. */
  close(): Promise<void>;
};

export type Containers = ReturnType<typeof createContainers>;

/** A value with a comma or a quote in it, as Docker reads its `--mount`. */
function mount(source: string, isReadOnly: boolean): string {
  const fields = ["type=bind", `src=${source}`, `dst=${source}`, ...(isReadOnly ? ["readonly"] : [])];
  return `--mount=${fields.map((field) => `"${field.replaceAll('"', '""')}"`).join(",")}`;
}

/** The addresses are arguments of the program and never a part of its text. */
function gatewayCommand(hosts: ReadonlyArray<string>): Array<string> {
  const source = readFileSync(new URL("./gateway.ts", import.meta.url), "utf8");
  const start = `startGateway({ hosts: process.argv.slice(1) }).once("listening", () => console.log(GATEWAY_READY));`;
  return ["node", "--input-type=module-typescript", "--eval", `${source}\n${start}`, "--", ...hosts];
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Unattended work runs its commands in containers: what a model has thought up, the project's own checks and its
 * preparation. Everything made here carries the label of this data folder, and only what carries it is removed.
 */
export function createContainers({
  connect,
  database,
  dataDir,
  emptyDir,
  now = () => new Date()
}: {
  connect?(): Promise<Docker>;
  database: AppDatabase;
  dataDir: string;
  /** Stands in for the configuration of Docker. */
  emptyDir: string;
  now?(): Date;
}) {
  const store = createSettingsStore(database);
  const label = `${HOME_LABEL}=${createHash("sha256").update(path.resolve(dataDir)).digest("hex").slice(0, 16)}`;
  const connecting = connect ?? (() => openDocker(emptyDir));
  /** Made by this process and not yet removed. */
  const own = new Set<string>();
  let docker: Docker | null = null;
  let reason: string | null = "";
  let isSwept = false;
  let pulling: Promise<void> | null = null;

  /** Settings that cannot be read close everything, and the night is still covered. */
  function settings(): ContainerSettings {
    const value = store.read(SETTINGS_KEY);
    if (value === undefined) return DEFAULT_CONTAINER_SETTINGS;
    const parsed = ContainerSettingsSchema.safeParse(value);
    if (parsed.success) return parsed.data;
    log.error("Read container settings failed, using the defaults", { error: parsed.error });
    return DEFAULT_CONTAINER_SETTINGS;
  }

  async function connected(): Promise<Docker> {
    docker ??= await connecting();
    return docker;
  }

  /** Removes what an earlier server left, and nothing that is in use. */
  async function sweep(engine: Docker): Promise<void> {
    const filter = ["--filter", `label=${label}`, "--format"];
    async function leftovers(args: ReadonlyArray<string>, field: string): Promise<Array<string>> {
      const { isOk, output } = await engine.ask([...args, ...filter, field]);
      if (!isOk) throw new ContainerError(output);
      return output.split("\n").filter((name) => name.startsWith(PREFIX) && !own.has(name));
    }
    for (const name of await leftovers(["ps", "--all"], "{{.Names}}")) await engine.ask(removal(name));
    for (const name of await leftovers(["network", "ls"], "{{.Name}}")) await engine.ask(["network", "rm", name]);
    isSwept = true;
  }

  /** Why Docker cannot be used now, or `null` when it can. */
  async function check(): Promise<string | null> {
    try {
      const engine = await connected();
      const { isOk, output } = await engine.ask(["version", "--format", "{{.Server.Version}}"]);
      if (!isOk) reason = output;
      else if (Number.parseInt(output, 10) < MIN_ENGINE) {
        reason = i18next.t("errors:containerOld", { needed: MIN_ENGINE, version: output });
      } else {
        reason = null;
        if (!isSwept) await sweep(engine);
      }
    } catch (error) {
      docker = null;
      reason = messageOf(error);
    }
    return reason;
  }

  async function ready(): Promise<Docker> {
    const problem = await check();
    if (problem !== null || !docker) throw new ContainerError(problem ?? "");
    return docker;
  }

  /** The image is public and fetched once; its digest says whether it is the right one. */
  async function fetchImage(engine: Docker): Promise<void> {
    if ((await engine.ask(["image", "inspect", "--format", "{{.Id}}", IMAGE])).isOk) return;
    pulling ??= engine
      .ask(["pull", "--quiet", IMAGE], { timeoutMs: PULL_MS })
      .then(({ isOk, output }) => {
        if (!isOk) throw new ContainerError(output);
      })
      .finally(() => {
        pulling = null;
      });
    await pulling;
  }

  function removal(name: string): Array<string> {
    return ["rm", "--force", "--volumes", name];
  }

  /** A command that was cut short may have left Docker in the middle of making its container. */
  async function remove(engine: Docker, name: string): Promise<void> {
    for (let tries = 0; tries < REMOVE_TRIES; tries += 1) {
      const { isOk, output } = await engine.ask(removal(name));
      if (isOk && output.includes(name)) break;
      await delay(300);
    }
    own.delete(name);
  }

  function open({ folder, runId }: BoxOptions): Box {
    const { hosts } = settings();
    const labels = [`--label=${label}`, `--label=${RUN_LABEL}=${runId}`];
    const boxName = `${PREFIX}${runId.slice(0, 8)}-${randomUUID().slice(0, 8)}`;
    const gatewayName = `${boxName}-gateway`;
    const user = typeof process.getuid === "function" ? [`--user=${process.getuid()}:${process.getgid?.() ?? 0}`] : [];
    let count = 0;
    let network: Promise<string> | null = null;
    /** Cut short, so looked for once more at the end. */
    const unsure = new Set<string>();

    /** A network without a way out, and in it a program that leads to the allowed hosts. */
    async function openNetwork(engine: Docker): Promise<string> {
      if (hosts.length === 0) return "none";
      async function must(args: ReadonlyArray<string>): Promise<void> {
        const { isOk, output } = await engine.ask(args, { timeoutMs: START_MS });
        if (!isOk) throw new ContainerError(output);
      }
      own.add(boxName);
      own.add(gatewayName);
      const isolated = ["ipv4", "ipv6"].map((ip) => `--opt=com.docker.network.bridge.gateway_mode_${ip}=isolated`);
      await must(["network", "create", "--internal", ...isolated, ...labels, boxName]);
      await must([
        "run",
        "--detach",
        `--name=${gatewayName}`,
        ...labels,
        ...CONFINED,
        "--user=1000:1000",
        IMAGE,
        ...gatewayCommand(hosts)
      ]);
      await must(["network", "connect", "--alias=gateway", boxName, gatewayName]);
      for (let tries = 0; tries < GATEWAY_TRIES; tries += 1) {
        const { output } = await engine.ask(["logs", gatewayName]);
        if (output.includes(GATEWAY_READY)) return boxName;
        await delay(250);
      }
      throw new ContainerError(gatewayName);
    }

    function variables(env: Record<string, string>): Record<string, string> {
      const proxy = `http://gateway:${GATEWAY_PORT}`;
      const proxies = {
        HTTP_PROXY: proxy,
        HTTPS_PROXY: proxy,
        http_proxy: proxy,
        https_proxy: proxy,
        NO_PROXY: "localhost,127.0.0.1,::1",
        NODE_USE_ENV_PROXY: "1",
        no_proxy: "localhost,127.0.0.1,::1"
      };
      const passed = Object.entries(env).filter(([name]) => /^\w+$/.test(name) && !DOCKER_VARIABLE.test(name));
      return { ...Object.fromEntries(passed), CI: "true", ...(hosts.length > 0 ? proxies : {}) };
    }

    return {
      async close() {
        if (!docker) return;
        const engine = docker;
        for (const name of unsure) await remove(engine, name);
        if (!network) return;
        await network.catch(() => undefined);
        if (!own.has(boxName)) return;
        await remove(engine, gatewayName);
        const { isOk, output } = await engine.ask(["network", "rm", boxName]);
        own.delete(boxName);
        if (isOk) return;
        /** The next look at Docker finds it by its label. */
        isSwept = false;
        log.warn("Remove container network failed", { boxName, output });
      },

      async run(command, { cwd, env, files = [], ...options }) {
        const engine = await ready();
        await fetchImage(engine);
        network ??= openNetwork(engine);
        const networkName = await network;
        count += 1;
        const name = `${boxName}-${count}`;
        const values = variables(env);
        own.add(name);
        const wrapper = [
          engine.program,
          "run",
          `--name=${name}`,
          ...labels,
          ...CONFINED,
          ...user,
          `--network=${networkName}`,
          mount(folder, false),
          /** Points at the repository, which is not in here; another target would mislead the server's git. */
          mount(path.join(folder, ".git"), true),
          ...files.map((file) => mount(file, true)),
          `--workdir=${cwd}`,
          "--env=HOME=/tmp",
          /** Only the names: a value in the arguments could be read by every program on this computer. */
          ...Object.keys(values).map((key) => `--env=${key}`),
          IMAGE
        ];
        const result = await runCommand(command, {
          ...options,
          cwd: folder,
          env: { ...values, ...engine.env },
          wrapper
        });
        if (result.exitCode === 0) {
          own.delete(name);
          return result;
        }
        /** The program is gone, but the container it asked for is not its child. */
        await remove(engine, name);
        if (result.exitCode === null) unsure.add(name);
        const isDockers = result.exitCode === 125 && /^docker: /m.test(result.output);
        const problem = isDockers ? result.output.trim().slice(-500) : options.signal.aborted ? null : await check();
        if (problem !== null) throw new ContainerError(problem);
        return result;
      }
    };
  }

  return {
    check,

    configure(input: ContainerSettings): Result<ContainerSettings> {
      try {
        store.write(SETTINGS_KEY, input);
        return [null, input];
      } catch (error) {
        return [categorizeServiceError(error, "Save container settings"), null];
      }
    },

    /** Whether work the foreman starts now has to run in a container. */
    isNeeded: (): boolean => isUnattended(settings(), now().getHours()),

    /** What the last look at Docker said. Starting work is decided in a transaction, where nobody can wait. */
    isReady: (): boolean => reason === null,

    open,

    async state(): Promise<Result<ContainerState>> {
      const problem = await check();
      return [
        null,
        { docker: { isReady: problem === null, reason: problem ?? "" }, image: IMAGE, settings: settings() }
      ];
    }
  };
}
