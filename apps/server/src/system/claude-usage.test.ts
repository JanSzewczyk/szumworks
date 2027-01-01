import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { ClaudeUsageStatus } from "@szumworks/shared/types/claude-usage";
import { expect, test, vi } from "vitest";

import { claudeEnv } from "#system/claude-cli";
import { createClaudeUsageReader, parseUsage } from "#system/claude-usage";

const SIGNED_IN = JSON.stringify({ loggedIn: true });
const SIGNED_OUT = JSON.stringify({ loggedIn: false });

function output(rateLimits: unknown): string {
  return [
    JSON.stringify({ subtype: "init", type: "system" }),
    JSON.stringify({ type: "assistant", usage_report: { rate_limits: rateLimits, session: {} } }),
    JSON.stringify({ type: "result" })
  ].join("\n");
}

const SESSION = {
  group: "session",
  is_active: true,
  kind: "session",
  percent: 77,
  resets_at: "2027-01-01T21:10:00+00:00",
  severity: "warning"
};

/** A `claude` that answers `/usage` with `usage` and `auth status` with `auth`. */
function fakeClaude(usage: Result<string>, auth = SIGNED_IN) {
  return vi.fn(
    (args: Array<string>): Promise<Result<string>> => Promise.resolve(args[0] === "auth" ? [null, auth] : usage)
  );
}

test("reads the limits in Claude's order, with the model a limit is for", () => {
  const usage = parseUsage(
    output({
      extra_usage: { currency: "EUR", is_enabled: true, monthly_limit: 5000, used_credits: 1250, utilization: 25 },
      limits: [
        SESSION,
        {
          group: "weekly",
          kind: "weekly_scoped",
          percent: 12.5,
          resets_at: null,
          scope: { model: { display_name: "Opus" }, surface: null },
          severity: "normal"
        }
      ]
    })
  );

  expect(usage).toEqual({
    extraUsage: { currency: "EUR", enabled: true, limit: 5000, percent: 25, used: 1250 },
    limits: [
      { kind: "session", percent: 77, resetsAt: "2027-01-01T21:10:00.000Z", scope: null, severity: "warning" },
      { kind: "weekly_scoped", percent: 12.5, resetsAt: null, scope: "Opus", severity: "normal" }
    ]
  });
});

test("keeps a kind it does not know and drops only the row it cannot read", () => {
  const usage = parseUsage(
    output({ limits: [{ kind: "monthly_new", percent: 3, resets_at: "soon" }, { kind: "session" }, SESSION] })
  );

  expect(usage?.limits.map((limit) => [limit.kind, limit.resetsAt])).toEqual([
    ["monthly_new", null],
    ["session", "2027-01-01T21:10:00.000Z"]
  ]);
  expect(usage?.extraUsage).toBeNull();
});

test.each([
  ["a report without limits", output(null)],
  ["no report", JSON.stringify({ type: "assistant" })],
  ["text that is not JSON", "Not logged in"],
  ["nothing", ""]
])("finds no usage in %s", (_name, text) => {
  expect(parseUsage(text)).toBeNull();
});

test("tells signed out from not knowing", async () => {
  const signedOut = createClaudeUsageReader({ claude: fakeClaude([null, output(null)], SIGNED_OUT) });
  const silent = createClaudeUsageReader({ claude: fakeClaude([null, output(null)], SIGNED_IN) });
  const missing = createClaudeUsageReader({
    claude: () => Promise.resolve([new ServiceError(ServiceErrorCode.INTERNAL, "ENOENT"), null])
  });

  expect((await signedOut.read({ refresh: false })).status).toBe(ClaudeUsageStatus.SIGNED_OUT);
  expect((await silent.read({ refresh: false })).status).toBe(ClaudeUsageStatus.UNAVAILABLE);
  expect((await missing.read({ refresh: false })).status).toBe(ClaudeUsageStatus.UNAVAILABLE);
});

test("calls made at the same time run claude once", async () => {
  const claude = fakeClaude([null, output({ limits: [SESSION] })]);
  const reader = createClaudeUsageReader({ claude });

  await Promise.all([reader.read({ refresh: false }), reader.read({ refresh: true })]);

  expect(claude).toHaveBeenCalledTimes(1);
});

test("keeps an answer for three minutes, and for thirty seconds when asked to refresh", async () => {
  let now = 0;
  const claude = fakeClaude([null, output({ limits: [SESSION] })]);
  const reader = createClaudeUsageReader({ claude, now: () => now });
  await reader.read({ refresh: false });

  now = 29_000;
  await reader.read({ refresh: true });
  expect(claude).toHaveBeenCalledTimes(1);

  now = 31_000;
  await reader.read({ refresh: true });
  expect(claude).toHaveBeenCalledTimes(2);

  now = 31_000 + 179_000;
  await reader.read({ refresh: false });
  expect(claude).toHaveBeenCalledTimes(2);

  now = 31_000 + 181_000;
  await reader.read({ refresh: false });
  expect(claude).toHaveBeenCalledTimes(3);
});

test("a refresh right after signing in asks again", async () => {
  const claude = fakeClaude([null, output(null)], SIGNED_OUT);
  const reader = createClaudeUsageReader({ claude, now: () => 0 });
  await reader.read({ refresh: false });
  claude.mockResolvedValue([null, output({ limits: [SESSION] })]);

  expect((await reader.read({ refresh: true })).status).toBe(ClaudeUsageStatus.OK);
});

test("claude does not inherit a surrounding session or an API key", () => {
  const env = claudeEnv({
    ANTHROPIC_API_KEY: "key",
    CLAUDE_CODE_OAUTH_TOKEN: "token",
    CLAUDE_CONFIG_DIR: "/config",
    CLAUDECODE: "1",
    HOME: "/home",
    PATH: "/bin"
  });

  expect(env).toEqual({ CLAUDE_CONFIG_DIR: "/config", HOME: "/home", PATH: "/bin" });
});
