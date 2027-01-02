import { type AgentRunner, NOTHING_SPENT } from "#adapters/agent-runner";

/** Less than this buys no work. */
export const SMALLEST_USD = 0.01;

/**
 * The same agents with a purse: a session never gets more than what is left of the evaluation's budget, and with
 * nothing left none starts. Only one session runs at a time, so what is left cannot be promised twice. A session is
 * stopped between two turns of the model, so the last turn may go a little over.
 */
export function withBudget(agents: AgentRunner, { leftUsd, onCut }: { leftUsd(): number; onCut(): void }): AgentRunner {
  return {
    missingPlugins: (request) => agents.missingPlugins(request),
    async run(request) {
      const spent = request.resume?.spent ?? NOTHING_SPENT;
      const left = leftUsd();
      if (left < SMALLEST_USD) {
        onCut();
        return { end: { kind: "limit", limit: "cost" }, sessionId: request.resume?.sessionId ?? null, spent };
      }
      /** The limit of a resumed session counts what it had spent before. */
      const maxCostUsd = Math.min(request.limits.maxCostUsd, spent.costUsd + left);
      const outcome = await agents.run({ ...request, limits: { ...request.limits, maxCostUsd } });
      const isOurs = maxCostUsd < request.limits.maxCostUsd;
      if (isOurs && outcome.end.kind === "limit" && outcome.end.limit === "cost") onCut();
      return outcome;
    },
    version: agents.version
  };
}
