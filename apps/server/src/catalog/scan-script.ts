import type { ModuleAgents } from "@szumworks/shared/schemas/project";
import { type AgentEnd, type AgentRequest, type AgentRunner, NOTHING_SPENT } from "#adapters/agent-runner";
import type { ScanAnswer } from "#catalog/scan-answer";

type Module = ScanAnswer["modules"][number];

/** A module as a model returns it, with nothing found but what a test names. */
export function moduleAnswer(
  path: string,
  { agents = {}, ...values }: Partial<Omit<Module, "agents">> & { agents?: ModuleAgents } = {}
): Module {
  return {
    agents: { developer: null, qa: null, reviewer: null, tester: null, ...agents },
    dependsOn: [],
    gateCommands: [],
    name: path,
    path,
    technology: null,
    ...values
  };
}

export function answer(values: Partial<ScanAnswer> = {}): AgentEnd {
  const output: ScanAnswer = {
    conflicts: [],
    gateCommands: [],
    modules: [moduleAnswer(".")],
    prepareCommand: null,
    startCommand: null,
    startUrl: null,
    variables: [],
    ...values
  };
  return { kind: "result", output };
}

export type ScanWork = (request: AgentRequest) => AgentEnd | Promise<AgentEnd>;

/** One entry per session; the last one repeats. Every session is kept in `requests`. */
export function scriptedAgent(...works: [ScanWork, ...Array<ScanWork>]) {
  const requests: Array<AgentRequest> = [];
  const runner: AgentRunner = {
    missingPlugins: () => Promise.resolve([]),
    async run(request) {
      const work = works[Math.min(requests.length, works.length - 1)] ?? works[0];
      requests.push(request);
      const end = await work(request);
      return { end, sessionId: "session", spent: { ...NOTHING_SPENT, costUsd: 0.1, turns: 5 } };
    },
    version: "test"
  };
  return { requests, runner };
}

/** Works until it is told to stop, as a session that reads a large repository. */
export const reads: ScanWork = ({ signal }) =>
  new Promise((resolve) => {
    if (signal.aborted) resolve({ kind: "stopped" });
    signal.addEventListener("abort", () => resolve({ kind: "stopped" }), { once: true });
  });
