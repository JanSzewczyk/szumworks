import type { Tokens } from "@szumworks/shared/schemas/run";
import type { z } from "zod";
import type { Verdict } from "#engine/access";

export type AgentPlugin = { name: string; folder: string };

/** What the session has used so far, over all its parts. */
export type AgentSpend = { costUsd: number; tokens: Tokens; turns: number };

export const NOTHING_SPENT: AgentSpend = {
  costUsd: 0,
  tokens: { cacheRead: 0, cacheWrite: 0, input: 0, output: 0 },
  turns: 0
};

/** A tool the server itself carries out for a session, such as looking at the running app. */
export type AgentTool = {
  /** As the session sees it, see `appTool`. */
  name: string;
  description: string;
  input: z.ZodRawShape;
  run(input: Record<string, unknown>): Promise<{ text: string; image?: Buffer; isError?: boolean }>;
};

export const TOOL_SERVER = "app";

/** What a session calls one of the server's tools. */
export function appTool(name: string): string {
  return `mcp__${TOOL_SERVER}__${name}`;
}

export type AgentEvent =
  | { type: "text"; text: string }
  | { type: "tool-start"; id: string; tool: string; input: Record<string, unknown> }
  | { type: "tool-end"; id: string; isError: boolean; output: string }
  | { type: "refused"; tool: string; reason: string };

export type AgentRequest = {
  /** Instructions that stand in the place of the system prompt. */
  instructions: string;
  prompt: string;
  /** Skills loaded into the session from its start, as `plugin:name`. */
  skills: ReadonlyArray<string>;
  plugins: ReadonlyArray<AgentPlugin>;
  model: string;
  tools: ReadonlyArray<string>;
  /** Carried out by the server, outside the session's sandbox. Most sessions have none. */
  appTools: ReadonlyArray<AgentTool>;
  /** Decides every tool call; the session itself allows nothing. */
  decide(tool: string, input: Record<string, unknown>): Verdict;
  /** JSON schema of the result. */
  outputSchema: Record<string, unknown>;
  limits: { maxTurns: number; maxCostUsd: number; timeoutMs: number };
  /** An earlier session to go on with, and what it has used. */
  resume: { sessionId: string; spent: AgentSpend } | null;
  cwd: string;
  env: Record<string, string | undefined>;
  sandbox: {
    allowRead: ReadonlyArray<string>;
    /** Besides the working folder. */
    allowWrite: ReadonlyArray<string>;
    denyRead: ReadonlyArray<string>;
    denyWrite: ReadonlyArray<string>;
  };
  transcriptFile: string;
  signal: AbortSignal;
  onSession(sessionId: string): void;
  onEvent(event: AgentEvent): void;
};

/** How a session ended. Everything but `result` leaves the step unfinished. */
export type AgentEnd =
  | { kind: "result"; output: unknown }
  | { kind: "limit"; limit: "turns" | "cost" | "time" }
  | { kind: "no-result"; detail: string }
  /** The subscription's limit; `resetsAt` when Claude says it. */
  | { kind: "usage-limit"; resetsAt: Date | null }
  | { kind: "plugins-missing"; names: Array<string> }
  | { kind: "signed-out"; detail: string }
  /** `isTransient`: the same session may well succeed when tried again. */
  | { kind: "failed"; detail: string; isTransient: boolean }
  | { kind: "stopped" };

export type AgentOutcome = { end: AgentEnd; sessionId: string | null; spent: AgentSpend };

/** The one door to a model. Tests put a scripted agent behind it. */
export type AgentRunner = {
  /** Version of what runs the agents, part of a run's configuration. */
  version: string;
  /** Plugins that Claude Code would not load. Asks no model. */
  missingPlugins(request: {
    plugins: ReadonlyArray<AgentPlugin>;
    cwd: string;
    env: Record<string, string | undefined>;
    signal: AbortSignal;
  }): Promise<Array<string>>;
  run(request: AgentRequest): Promise<AgentOutcome>;
};
