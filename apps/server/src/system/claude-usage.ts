import { getLogger } from "@logtape/logtape";
import type { ClaudeExtraUsage, ClaudeLimit, ClaudeUsage } from "@szumworks/shared/schemas/claude-usage";
import { ClaudeUsageStatus } from "@szumworks/shared/types/claude-usage";
import { z } from "zod";

import type { ClaudeCli } from "#system/claude-cli";

const log = getLogger(["app", "claude-usage"]);

/** Claude limits how often usage may be read. */
const KEEP_MS = 3 * 60_000;
const KEEP_ON_REFRESH_MS = 30_000;

/** A built-in command: it reaches no model and costs nothing. The rest keeps hooks, tools and history out. */
const USAGE_ARGS = ["-p", "/usage", "--output-format", "stream-json", "--verbose"].concat([
  "--setting-sources",
  "",
  "--strict-mcp-config",
  "--tools",
  "",
  "--no-session-persistence"
]);

const Scope = z.object({ display_name: z.string() }).nullish();

/** Claude Code marks the report as experimental, so only what the page cannot do without is required. */
const Limit = z.object({
  kind: z.string(),
  percent: z.number(),
  resets_at: z.string().nullish(),
  scope: z.object({ model: Scope, surface: Scope }).nullish(),
  severity: z.string().nullish()
});

const ExtraUsage = z.object({
  /** Formatting an amount throws on anything that is not a currency code. */
  currency: z
    .string()
    .regex(/^[A-Za-z]{3}$/)
    .nullish(),
  is_enabled: z.boolean(),
  monthly_limit: z.number().nullish(),
  used_credits: z.number().nullish(),
  utilization: z.number().nullish()
});

const Report = z.object({
  usage_report: z.object({
    rate_limits: z.object({ extra_usage: z.unknown().optional(), limits: z.array(z.unknown()).nullish() })
  })
});

const AuthStatus = z.object({ loggedIn: z.boolean() });

function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function isoDate(value: string | null | undefined): string | null {
  const date = new Date(value ?? Number.NaN);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function toLimit(row: unknown): Array<ClaudeLimit> {
  const { data } = Limit.safeParse(row);
  if (!data) return [];
  return [
    {
      kind: data.kind,
      percent: data.percent,
      resetsAt: isoDate(data.resets_at),
      scope: data.scope?.model?.display_name ?? data.scope?.surface?.display_name ?? null,
      severity: data.severity ?? "normal"
    }
  ];
}

function toExtraUsage(value: unknown): ClaudeExtraUsage | null {
  const { data } = ExtraUsage.safeParse(value);
  if (!data) return null;
  return {
    currency: data.currency ?? "USD",
    enabled: data.is_enabled,
    limit: data.monthly_limit ?? null,
    percent: data.utilization ?? null,
    used: data.used_credits ?? null
  };
}

/** The plan's limits from the output of `/usage`, or `null` when it holds none. */
export function parseUsage(output: string): Pick<ClaudeUsage, "extraUsage" | "limits"> | null {
  for (const line of output.split("\n")) {
    const { data } = Report.safeParse(json(line));
    if (data) {
      const { extra_usage, limits } = data.usage_report.rate_limits;
      return { extraUsage: toExtraUsage(extra_usage), limits: (limits ?? []).flatMap(toLimit) };
    }
  }
  return null;
}

export type ClaudeUsageReader = ReturnType<typeof createClaudeUsageReader>;

export function createClaudeUsageReader({ claude, now = Date.now }: { claude: ClaudeCli; now?(): number }) {
  let last: { at: number; usage: ClaudeUsage } | undefined;
  let running: Promise<ClaudeUsage> | undefined;

  async function ask(): Promise<Omit<ClaudeUsage, "readAt">> {
    const [usageError, output] = await claude(USAGE_ARGS);
    const usage = usageError ? null : parseUsage(output);
    if (usage) return { ...usage, status: ClaudeUsageStatus.OK };
    const nothing = { extraUsage: null, limits: [] };
    const [authError, auth] = await claude(["auth", "status"]);
    if (!authError && AuthStatus.safeParse(json(auth)).data?.loggedIn === false) {
      return { ...nothing, status: ClaudeUsageStatus.SIGNED_OUT };
    }
    log.warn("Read Claude usage failed", { error: usageError ?? authError });
    return { ...nothing, status: ClaudeUsageStatus.UNAVAILABLE };
  }

  async function read(): Promise<ClaudeUsage> {
    const answer = await ask();
    const at = now();
    const usage = { ...answer, readAt: new Date(at).toISOString() };
    last = { at, usage };
    return usage;
  }

  return {
    /** Never fails: not knowing the limits is an answer too. Calls made at the same time share one read. */
    read({ refresh }: { refresh: boolean }): Promise<ClaudeUsage> {
      /** After a failure, asking again is how the user checks that signing in helped. */
      const keep = !refresh ? KEEP_MS : last?.usage.status === ClaudeUsageStatus.OK ? KEEP_ON_REFRESH_MS : 0;
      if (last && now() - last.at < keep) return Promise.resolve(last.usage);
      running ??= read().finally(() => {
        running = undefined;
      });
      return running;
    }
  };
}
