import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  createSdkMcpServer,
  type Options,
  query,
  type SDKMessage,
  type SDKResultMessage,
  type SDKSystemMessage,
  type SDKUserMessage,
  tool
} from "@anthropic-ai/claude-agent-sdk";
import { getLogger } from "@logtape/logtape";
import type {
  AgentEnd,
  AgentOutcome,
  AgentPlugin,
  AgentRequest,
  AgentRunner,
  AgentSpend,
  AgentTool
} from "#adapters/agent-runner";
import { appTool, NOTHING_SPENT, TOOL_SERVER } from "#adapters/agent-runner";
import { killGroup, type ProcessRegistry } from "#adapters/processes";

const log = getLogger(["app", "agent"]);

/** How long a session may take to hand in its result and cost after it was told to stop. */
const WIND_DOWN_MS = 8000;

/** The pinned version of the SDK, which brings its own Claude Code. */
const { dependencies } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
  dependencies: { "@anthropic-ai/claude-agent-sdk": string };
};
const VERSION = dependencies["@anthropic-ai/claude-agent-sdk"];

const AGENT = "member";

/** Package registries: a session may add a dependency. Everything else, GitHub included, stays out of reach. */
const ALLOWED_DOMAINS = ["registry.npmjs.org", "registry.yarnpkg.com", "pypi.org", "files.pythonhosted.org"];

const SIGNED_OUT = new Set(["authentication_failed", "oauth_org_not_allowed", "account_on_hold", "billing_error"]);
const TRANSIENT = new Set(["overloaded", "server_error", "unknown"]);

const MAX_TOOL_OUTPUT = 4000;

/** Lets the SDK end the process it knows while the whole group goes with it, also after the server was killed. */
function spawner(
  processes: ProcessRegistry,
  onError: (text: string) => void
): NonNullable<Options["spawnClaudeCodeProcess"]> {
  return ({ command, args, cwd, env }) => {
    const child = spawn(command, args, { cwd, detached: true, env, stdio: ["pipe", "pipe", "pipe"] });
    const { pid } = child;
    const forget = pid === undefined ? undefined : processes.track(pid, "claude");
    child.stderr.setEncoding("utf8").on("data", onError);
    child.on("exit", () => {
      if (pid !== undefined) killGroup(pid);
      forget?.();
    });
    return child;
  };
}

function pluginOptions(plugins: ReadonlyArray<AgentPlugin>): NonNullable<Options["plugins"]> {
  return plugins.map(({ folder }) => ({ path: folder, skipMcpDiscovery: true, type: "local" }));
}

/** What every session shares: nothing of the user's or the repository's settings, hooks and MCP servers. */
function isolated(processes: ProcessRegistry, onError: (text: string) => void): Options {
  return {
    permissionMode: "dontAsk",
    settingSources: [],
    settingsDelivery: "initialize",
    spawnClaudeCodeProcess: spawner(processes, onError),
    strictMcpConfig: true
  };
}

/** Claude Code goes on without a plugin it cannot load, so what it loaded is compared with what was asked for. */
export function absentPlugins(
  expected: ReadonlyArray<AgentPlugin>,
  init: Pick<SDKSystemMessage, "plugins" | "plugin_errors">
): Array<string> {
  const loaded = new Set(init.plugins.map((plugin) => plugin.name));
  const broken = new Set((init.plugin_errors ?? []).map((error) => error.plugin.split("@")[0]));
  return expected.map((plugin) => plugin.name).filter((name) => !loaded.has(name) || broken.has(name));
}

/**
 * A session that is resumed goes on counting from the totals of its transcript, when it finds them. A lower
 * number than before means it did not, and then it is only the new part.
 */
export function spentBy(result: SDKResultMessage, before: AgentSpend): AgentSpend {
  const models = Object.values(result.modelUsage);
  const now = {
    cacheRead: models.reduce((sum, model) => sum + model.cacheReadInputTokens, 0),
    cacheWrite: models.reduce((sum, model) => sum + model.cacheCreationInputTokens, 0),
    input: models.reduce((sum, model) => sum + model.inputTokens, 0),
    output: models.reduce((sum, model) => sum + model.outputTokens, 0)
  };
  const isTotal = result.total_cost_usd >= before.costUsd;
  return {
    costUsd: isTotal ? result.total_cost_usd : before.costUsd + result.total_cost_usd,
    tokens: isTotal
      ? now
      : {
          cacheRead: before.tokens.cacheRead + now.cacheRead,
          cacheWrite: before.tokens.cacheWrite + now.cacheWrite,
          input: before.tokens.input + now.input,
          output: before.tokens.output + now.output
        },
    turns: before.turns + result.num_turns
  };
}

/** What the session said about itself before its result. */
type Signals = { error: string | null; text: string; limitResetsAt: Date | null; isLimited: boolean };

export function endOf(result: SDKResultMessage, signals: Signals): AgentEnd {
  if (result.subtype === "error_max_turns") return { kind: "limit", limit: "turns" };
  if (result.subtype === "error_max_budget_usd") return { kind: "limit", limit: "cost" };
  const detail = (result.subtype === "success" ? result.result : result.errors.join("\n")) || signals.text;
  if (result.subtype === "error_max_structured_output_retries") return { detail, kind: "no-result" };
  if (result.subtype === "success" && !result.is_error) {
    return result.structured_output === undefined
      ? { detail, kind: "no-result" }
      : { kind: "result", output: result.structured_output };
  }
  if (signals.isLimited || signals.error === "rate_limit") {
    return { kind: "usage-limit", resetsAt: signals.limitResetsAt };
  }
  if (signals.error && SIGNED_OUT.has(signals.error)) return { detail, kind: "signed-out" };
  return { detail, isTransient: signals.error === null || TRANSIENT.has(signals.error), kind: "failed" };
}

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return (content as Array<{ text?: string }>).map((part) => part.text ?? "").join("\n");
}

function report(message: SDKMessage, request: AgentRequest, signals: Signals): void {
  if (message.type === "rate_limit_event") {
    const { resetsAt, status } = message.rate_limit_info;
    signals.isLimited = status === "rejected";
    if (resetsAt !== undefined) signals.limitResetsAt = new Date(resetsAt * 1000);
  } else if (message.type === "assistant") {
    signals.error = message.error ?? null;
    for (const block of message.message.content) {
      if (block.type === "text" && block.text.trim()) {
        signals.text = block.text;
        request.onEvent({ text: block.text, type: "text" });
      } else if (block.type === "tool_use" && block.name !== "StructuredOutput") {
        const input = block.input as Record<string, unknown>;
        request.onEvent({ id: block.id, input, tool: block.name, type: "tool-start" });
      }
    }
  } else if (message.type === "user" && Array.isArray(message.message.content)) {
    for (const block of message.message.content) {
      if (typeof block === "string" || block.type !== "tool_result") continue;
      const output = textOf(block.content).slice(0, MAX_TOOL_OUTPUT);
      request.onEvent({ id: block.tool_use_id, isError: block.is_error === true, output, type: "tool-end" });
    }
  }
}

function userMessage(text: string): SDKUserMessage {
  return { message: { content: text, role: "user" }, parent_tool_use_id: null, type: "user" };
}

/** The server's tools, in its own process: they are not in the sandbox and take nothing but their input. */
function toolServer(tools: ReadonlyArray<AgentTool>): NonNullable<Options["mcpServers"]> {
  if (tools.length === 0) return {};
  return {
    [TOOL_SERVER]: createSdkMcpServer({
      name: TOOL_SERVER,
      tools: tools.map(({ description, input, name, run }) =>
        tool(name, description, input, async (values) => {
          const { image, isError = false, text } = await run(values);
          const picture = image
            ? [{ data: image.toString("base64"), mimeType: "image/png", type: "image" as const }]
            : [];
          return { content: [{ text, type: "text" as const }, ...picture], isError };
        })
      )
    })
  };
}

/** A prompt that keeps the session's input open, which is what makes it possible to interrupt it. */
function openPrompt(text: string) {
  const ended = Promise.withResolvers<void>();
  async function* messages(): AsyncGenerator<SDKUserMessage> {
    yield userMessage(text);
    await ended.promise;
  }
  return { close: () => ended.resolve(), messages: messages() };
}

export function createClaudeAgent({ processes }: { processes: ProcessRegistry }): AgentRunner {
  async function run(request: AgentRequest): Promise<AgentOutcome> {
    const { limits, resume, signal } = request;
    const before = resume?.spent ?? NOTHING_SPENT;
    const signals: Signals = { error: null, isLimited: false, limitResetsAt: null, text: "" };
    const controller = new AbortController();
    const prompt = openPrompt(request.prompt);
    mkdirSync(path.dirname(request.transcriptFile), { mode: 0o700, recursive: true });
    const transcript = createWriteStream(request.transcriptFile, { flags: "a", mode: 0o600 });
    let sessionId = resume?.sessionId ?? null;
    let spent = before;
    /** Why the session was ended from here, which then says more than its own result. */
    let cut: AgentEnd | null = null;
    let end: AgentEnd = { detail: "", isTransient: true, kind: "failed" };
    let stderr = "";
    function onError(text: string): void {
      stderr = (stderr + text).slice(-MAX_TOOL_OUTPUT);
    }

    const session = query({
      options: {
        ...isolated(processes, onError),
        abortController: controller,
        agent: AGENT,
        agents: {
          [AGENT]: {
            description: AGENT,
            model: request.model,
            prompt: request.instructions,
            skills: [...request.skills],
            tools: [...request.tools, ...request.appTools.map(({ name }) => appTool(name))]
          }
        },
        cwd: request.cwd,
        env: request.env,
        hooks: {
          PreToolUse: [
            {
              hooks: [
                async (input) => {
                  if (input.hook_event_name !== "PreToolUse") return {};
                  const verdict = request.decide(input.tool_name, (input.tool_input ?? {}) as Record<string, unknown>);
                  if (!verdict.allowed) {
                    request.onEvent({ reason: verdict.reason, tool: input.tool_name, type: "refused" });
                  }
                  return {
                    hookSpecificOutput: {
                      hookEventName: "PreToolUse",
                      permissionDecision: verdict.allowed ? "allow" : "deny",
                      ...(verdict.allowed ? {} : { permissionDecisionReason: verdict.reason })
                    }
                  };
                }
              ],
              onFailure: "block"
            }
          ]
        },
        maxBudgetUsd: Math.max(0.01, limits.maxCostUsd - before.costUsd),
        maxTurns: Math.max(1, limits.maxTurns - before.turns),
        mcpServers: toolServer(request.appTools),
        model: request.model,
        outputFormat: { schema: request.outputSchema, type: "json_schema" },
        plugins: pluginOptions(request.plugins),
        ...(resume ? { resume: resume.sessionId } : {}),
        sandbox: {
          allowUnsandboxedCommands: false,
          autoAllowBashIfSandboxed: true,
          enabled: true,
          failIfUnavailable: true,
          filesystem: {
            allowRead: [...request.sandbox.allowRead],
            allowWrite: [...request.sandbox.allowWrite],
            denyRead: [...request.sandbox.denyRead],
            denyWrite: [...request.sandbox.denyWrite]
          },
          /** No local ports: the app's own API listens on one, and a session could approve its own work there. */
          network: { allowedDomains: ALLOWED_DOMAINS, allowLocalBinding: false, strictAllowlist: true }
        },
        skills: "all",
        tools: [...request.tools],
        /** The task's text may come from an issue, so a path or a command in it is only text. */
        verbatimPrompts: true
      },
      prompt: prompt.messages
    });

    let windDown: NodeJS.Timeout | undefined;
    /** Asks first, so the session still reports what it has cost. */
    function cutShort(reason: AgentEnd): void {
      if (cut) return;
      cut = reason;
      windDown = setTimeout(() => controller.abort(), WIND_DOWN_MS);
      session.interrupt().catch(() => controller.abort());
    }
    function onStop(): void {
      cutShort({ kind: "stopped" });
    }
    const timer = setTimeout(() => cutShort({ kind: "limit", limit: "time" }), limits.timeoutMs);
    signal.addEventListener("abort", onStop, { once: true });
    if (signal.aborted) onStop();

    try {
      for await (const message of session) {
        transcript.write(`${JSON.stringify(message)}\n`);
        if (message.type === "system" && message.subtype === "init") {
          sessionId = message.session_id;
          request.onSession(sessionId);
          const names = absentPlugins(request.plugins, message);
          if (names.length > 0) cutShort({ kind: "plugins-missing", names });
        }
        report(message, request, signals);
        if (message.type !== "result") continue;
        spent = spentBy(message, before);
        end = endOf(message, signals);
        break;
      }
    } catch (error) {
      /** The error itself only says that the process ended. */
      const detail = stderr.trim() || (error instanceof Error ? error.message : String(error));
      if (!cut) log.warn("Agent session failed", { error });
      end = { detail, isTransient: true, kind: "failed" };
    } finally {
      clearTimeout(timer);
      clearTimeout(windDown);
      signal.removeEventListener("abort", onStop);
      prompt.close();
      session.close();
      await new Promise<void>((resolve) => transcript.end(resolve));
    }
    /** A session that handed in its result just before it was cut has finished. */
    return { end: cut && end.kind !== "result" ? cut : end, sessionId, spent };
  }

  return {
    async missingPlugins({ plugins, cwd, env, signal }) {
      if (plugins.length === 0) return [];
      const controller = new AbortController();
      function onStop(): void {
        controller.abort();
      }
      signal.addEventListener("abort", onStop, { once: true });
      /** A built-in command: the session starts, loads the plugins and reaches no model. */
      const session = query({
        options: {
          ...isolated(processes, (text) => log.warn("Claude Code wrote to stderr", { text })),
          abortController: controller,
          cwd,
          env,
          persistSession: false,
          plugins: pluginOptions(plugins),
          tools: []
        },
        prompt: "/usage"
      });
      try {
        for await (const message of session) {
          if (message.type === "system" && message.subtype === "init") return absentPlugins(plugins, message);
        }
        return [];
      } finally {
        signal.removeEventListener("abort", onStop);
        session.close();
      }
    },
    run,
    version: VERSION
  };
}
