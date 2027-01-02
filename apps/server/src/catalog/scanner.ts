import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { getLogger } from "@logtape/logtape";
import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import {
  type Project,
  type ProjectInput,
  ProjectInputSchema,
  type ScanResult
} from "@szumworks/shared/schemas/project";
import { CatalogKind } from "@szumworks/shared/types/agent-catalog";
import { MemberModel, Permission } from "@szumworks/shared/types/team";
import { catalogFor } from "@szumworks/shared/utils/agent-catalog";
import { redactSecrets } from "@szumworks/shared/utils/task-prompt";
import i18next from "i18next";
import { z } from "zod";
import type { AgentEnd, AgentRunner } from "#adapters/agent-runner";
import { secretFolders } from "#adapters/command-sandbox";
import { readAgentCatalog } from "#catalog/agents";
import {
  defaultBranch,
  git,
  listBranches,
  originUrl,
  type Revision,
  removeCheckout,
  resolveBranch
} from "#catalog/git";
import { checkAnswer, type Proposal, ScanAnswerSchema } from "#catalog/scan-answer";
import { scanInstructions, scanPrompt } from "#catalog/scan-prompt";
import { locateRepository } from "#catalog/source";
import { createAccess } from "#engine/access";
import { agentEnv, emptyConfigDir } from "#engine/environment";

const log = getLogger(["app", "catalog", "scanner"]);

const SCAN_MODEL = MemberModel.SONNET;

/** For the whole scan, its second try included. */
const LIMITS = { maxCostUsd: 1.5, maxTurns: 50, timeoutMs: 6 * 60_000 };

const TRIES = 2;

const CHECKOUT_TIMEOUT_MS = 60_000;

/** Folders of scans, beside the ones of runs and of gate runs in the same place. */
const PREFIX = "scan-";

/** Stands for the scanned repository in the agent catalog, which knows only projects. */
const CANDIDATE = "scanned-repository";

export type ScannerOptions = {
  agents: AgentRunner;
  claudeDir: string;
  dataDir: string;
  transcriptsDir: string;
  worktreesDir: string;
  limits?: typeof LIMITS;
};

type Scan = {
  files: ReadonlyArray<string>;
  /** The project that is scanned again. */
  project: Project | null;
  revision: Revision;
  root: string;
  signal: AbortSignal;
};

function problemOf(end: AgentEnd): string {
  switch (end.kind) {
    case "signed-out":
      return i18next.t("errors:scanSignedOut");
    case "usage-limit":
      return i18next.t("errors:scanUsageLimit");
    case "limit":
      return i18next.t("errors:scanLimit");
    case "failed":
      return i18next.t("errors:scanFailed", { reason: end.detail });
    default:
      return i18next.t("errors:scanNoAnswer");
  }
}

/** What is left to fill in by hand when no model has read the repository. */
function emptyProposal(name: string): Pick<Proposal, "conflicts" | "sources"> & Omit<Proposal, "rejected"> {
  return {
    conflicts: [],
    env: {},
    gateCommands: [],
    modules: [
      {
        agents: {},
        dependsOn: [],
        gateCommands: [],
        implementer: null,
        name,
        path: ".",
        profileId: "other",
        technology: ""
      }
    ],
    prepareCommand: "",
    sources: [],
    startCommand: "",
    startUrl: ""
  };
}

export type Scanner = ReturnType<typeof createScanner>;

/** Has a model read one commit of a repository and proposes a project from what it can prove. */
export function createScanner(options: ScannerOptions) {
  const { agents, claudeDir, dataDir, limits = LIMITS, transcriptsDir, worktreesDir } = options;
  const active = new Map<string, { controller: AbortController; finished: Promise<unknown> }>();
  let stopped = false;

  async function ask(scan: Scan, folder: string, id: string): Promise<Proposal | { problem: string }> {
    const { files, project, revision, root, signal } = scan;
    const startedAt = Date.now();
    const found = catalogFor(
      readAgentCatalog({ claudeDir, projects: [{ id: CANDIDATE, name: path.basename(root), path: folder }] }),
      CANDIDATE
    ).entries.filter((entry) => entry.kind === CatalogKind.AGENT);
    const env = project?.env ?? {};
    function show(text: string): string {
      return redactSecrets(text, env);
    }
    const current = project
      ? [
          project.prepareCommand,
          project.startCommand,
          ...project.gateCommands,
          ...project.modules.flatMap((module) => module.gateCommands)
        ].filter(Boolean)
      : [];
    const facts = {
      agentNames: new Set(found.map((entry) => entry.name)),
      commands: new Map(current.map((command) => [show(command).trim(), command])),
      files,
      folder,
      /** From the commit and not from the checkout, where a link could lead out of it. */
      async read(file: string): Promise<string> {
        const [error, content] = await git(root, ["show", `${revision.commit}:${file}`]);
        if (error) throw error;
        return content;
      }
    };

    let end: AgentEnd = { detail: "", kind: "no-result" };
    let costUsd = 0;
    let turns = 0;
    let proposal: Proposal | null = null;
    let attempts = 0;
    while (attempts < TRIES && !signal.aborted && proposal === null) {
      const left = {
        maxCostUsd: limits.maxCostUsd - costUsd,
        maxTurns: limits.maxTurns - turns,
        timeoutMs: limits.timeoutMs - (Date.now() - startedAt)
      };
      if (left.maxCostUsd <= 0 || left.maxTurns <= 0 || left.timeoutMs <= 0) break;
      attempts += 1;
      const outcome = await agents.run({
        appTools: [],
        cwd: folder,
        decide: createAccess({ folders: ["."], permissions: [Permission.READ], readable: [], worktree: folder }),
        env: agentEnv(process.env, {}, emptyConfigDir(dataDir)),
        instructions: scanInstructions(),
        limits: left,
        model: SCAN_MODEL,
        onEvent: () => undefined,
        onSession: () => undefined,
        outputSchema: z.toJSONSchema(ScanAnswerSchema, { target: "draft-7" }) as Record<string, unknown>,
        plugins: [],
        prompt: show(scanPrompt({ agents: found, files, project, root, show })),
        resume: null,
        sandbox: {
          allowRead: [folder],
          allowWrite: [],
          denyRead: [dataDir, root, ...secretFolders()],
          denyWrite: [folder]
        },
        signal,
        skills: [],
        tools: ["Read", "Glob", "Grep"],
        transcriptFile: path.join(transcriptsDir, "scans", `${id}.jsonl`)
      });
      costUsd += outcome.spent.costUsd;
      turns += outcome.spent.turns;
      ({ end } = outcome);
      if (end.kind === "result") {
        const answer = ScanAnswerSchema.safeParse(end.output);
        const checked = answer.success ? await checkAnswer(answer.data, facts) : null;
        if (checked && checked.modules.length > 0) proposal = checked;
      } else if (end.kind !== "no-result" && !(end.kind === "failed" && end.isTransient)) break;
    }
    log.info("Repository scanned", {
      attempts,
      costUsd,
      durationMs: Date.now() - startedAt,
      end: end.kind,
      rejected: proposal?.rejected ?? [],
      scanId: id,
      turns
    });
    return proposal ?? { problem: problemOf(end) };
  }

  async function propose(scan: Scan): Promise<Proposal | { problem: string }> {
    const id = randomUUID();
    const name = `${PREFIX}${id}`;
    const folder = path.join(worktreesDir, name);
    const controller = new AbortController();
    const signal = AbortSignal.any([scan.signal, controller.signal]);
    const ended = Promise.withResolvers<void>();
    /** Before the folder exists, so that a clean-up under way never takes it. */
    active.set(name, { controller, finished: ended.promise });
    try {
      mkdirSync(worktreesDir, { mode: 0o700, recursive: true });
      const [error] = await git(
        scan.root,
        ["worktree", "add", "--detach", folder, scan.revision.commit],
        CHECKOUT_TIMEOUT_MS
      );
      if (error) return { problem: i18next.t("errors:scanFailed", { reason: error.message }) };
      return await ask({ ...scan, signal }, realpathSync(folder), id);
    } catch (error) {
      log.error("Scan failed", { error, scanId: id });
      const reason = error instanceof Error ? error.message : String(error);
      return { problem: i18next.t("errors:scanFailed", { reason }) };
    } finally {
      await removeCheckout(scan.root, folder);
      active.delete(name);
      ended.resolve();
    }
  }

  return {
    /** Removes the checkouts a crash left behind. A scan keeps no record, so the folder itself says whose it is. */
    async recover(): Promise<void> {
      if (!existsSync(worktreesDir)) return;
      for (const name of readdirSync(worktreesDir)) {
        if (!name.startsWith(PREFIX) || active.has(name)) continue;
        const folder = path.join(worktreesDir, name);
        const [error, common] = await git(folder, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
        await removeCheckout(error ? null : common, folder);
      }
    },

    /**
     * Reads the proposal from the main branch, which may differ from what is checked out. Without an answer of the
     * model it still returns what git knows, with the reason in `problem`.
     */
    async scan(
      input: string,
      { branch, project = null, signal }: { branch?: string | undefined; project?: Project | null; signal: AbortSignal }
    ): Promise<Result<ScanResult>> {
      const [locateError, root] = await locateRepository(input);
      if (locateError) return [locateError, null];

      const [branchesError, branches] = await listBranches(root);
      if (branchesError) return [branchesError, null];
      const mainBranch = branch ?? (await defaultBranch(root, branches));

      const [revisionError, revision] = await resolveBranch(root, mainBranch);
      if (revisionError) return [revisionError, null];

      const [listError, listing] = await git(root, ["ls-tree", "-r", "-z", "--name-only", revision.commit]);
      if (listError) return [listError, null];
      const remoteUrl = await originUrl(root);

      if (stopped) return [new ServiceError(ServiceErrorCode.UNAVAILABLE, i18next.t("errors:appClosing")), null];
      const proposal = signal.aborted
        ? { problem: i18next.t("errors:scanNoAnswer") }
        : await propose({ files: listing.split("\0").filter(Boolean), project, revision, root, signal });

      const name = path.basename(root);
      const problem = "problem" in proposal ? proposal.problem : null;
      const { conflicts, sources, ...values } = "problem" in proposal ? emptyProposal(name) : proposal;
      const proposed: ProjectInput = {
        ...values,
        description: "",
        enabled: true,
        lines: DEFAULT_LINES,
        mainBranch,
        name,
        path: root
      };
      return [
        null,
        { ...revision, branches, conflicts, input: ProjectInputSchema.parse(proposed), problem, remoteUrl, sources }
      ];
    },

    async stop(): Promise<void> {
      stopped = true;
      const running = [...active.values()];
      for (const { controller } of running) controller.abort();
      await Promise.all(running.map(({ finished }) => finished));
    }
  };
}
