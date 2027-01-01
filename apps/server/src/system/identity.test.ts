import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { expect, test, vi } from "vitest";

import { accountRoutes } from "#system/account-routes";
import { createClaudeUsageReader } from "#system/claude-usage";
import { createIdentityReader } from "#system/identity";

const AVATAR = "https://avatars.githubusercontent.com/u/1";

function user(fields: Record<string, unknown>): Result<string> {
  return [null, JSON.stringify({ avatar_url: AVATAR, login: "octocat", name: "Octo Cat", ...fields })];
}

const SILENT: Result<string> = [new ServiceError(ServiceErrorCode.UNAVAILABLE, "offline"), null];

test("reads the name and the avatar", async () => {
  const identity = await createIdentityReader({ gh: () => Promise.resolve(user({})) }).read();

  expect(identity).toEqual({ avatarUrl: AVATAR, login: "octocat", name: "Octo Cat" });
});

test.each([[null], [""], ["  "]])("an account named %j goes by its login", async (name) => {
  const identity = await createIdentityReader({ gh: () => Promise.resolve(user({ name })) }).read();

  expect(identity?.name).toBe("octocat");
});

test.each<[string, Result<string>]>([
  ["silence", SILENT],
  ["text that is not JSON", [null, "<html>"]],
  ["an avatar that is not an https address", user({ avatar_url: "javascript:alert(1)" })]
])("%s gives no identity", async (_name, answer) => {
  expect(await createIdentityReader({ gh: () => Promise.resolve(answer) }).read()).toBeNull();
});

test("asks GitHub again after a failure, and once an hour after an answer", async () => {
  let now = 0;
  const gh = vi.fn((): Promise<Result<string>> => Promise.resolve(SILENT));
  const reader = createIdentityReader({ gh, now: () => now });
  await reader.read();
  gh.mockResolvedValue(user({}));

  await reader.read();
  await reader.read();
  expect(gh).toHaveBeenCalledTimes(2);

  now = 61 * 60_000;
  await reader.read();
  expect(gh).toHaveBeenCalledTimes(3);
});

test("the API answers 200 when neither GitHub nor Claude does", async () => {
  const app = accountRoutes({
    claudeUsage: createClaudeUsageReader({ claude: () => Promise.resolve(SILENT) }),
    identity: createIdentityReader({ gh: () => Promise.resolve(SILENT) })
  });

  const identity = await app.request("/api/identity");
  const usage = await app.request("/api/claude-usage");

  expect([identity.status, await identity.json()]).toEqual([200, null]);
  expect(usage.status).toBe(200);
  expect(await usage.json()).toMatchObject({ limits: [], status: "unavailable" });
});
