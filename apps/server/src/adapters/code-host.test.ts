import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { beforeEach, expect, test } from "vitest";
import { ciOf, createCodeHost } from "#adapters/code-host";

const URL = "https://github.com/acme/shop/pull/7";
const NEW = { base: "main", body: "B", branch: "szumworks/1", repository: "acme/shop", title: "T" };
const CREATED = "2027-01-01T10:00:00Z";

let calls: Array<Array<string>>;
/** Answers by the first words of the command. */
let answers: Record<string, Result<string>>;
let time: number;

function pull(values: object = {}): string {
  return JSON.stringify({
    createdAt: CREATED,
    headRefOid: "abc",
    state: "OPEN",
    statusCheckRollup: [],
    url: URL,
    ...values
  });
}

function refused(message: string): Result<string> {
  return [new ServiceError(ServiceErrorCode.UNAVAILABLE, message), null];
}

function host() {
  return createCodeHost({
    gh: (args) => {
      calls.push(args);
      const key = Object.keys(answers).find((start) => args.join(" ").startsWith(start));
      return Promise.resolve(
        key === undefined ? refused(`no answer for ${args.join(" ")}`) : (answers[key] ?? refused(""))
      );
    },
    now: () => time
  });
}

beforeEach(() => {
  calls = [];
  answers = {};
  time = Date.parse(CREATED) + 10 * 60_000;
});

test.each([
  ["no checks", [], "none"],
  ["all green", [{ conclusion: "SUCCESS", status: "COMPLETED" }, { state: "SUCCESS" }], "passed"],
  ["skipped ones", [{ conclusion: "SKIPPED", status: "COMPLETED" }], "passed"],
  ["one still going", [{ conclusion: "SUCCESS", status: "COMPLETED" }, { status: "IN_PROGRESS" }], "pending"],
  ["one red while others go", [{ status: "QUEUED" }, { conclusion: "FAILURE", status: "COMPLETED" }], "failed"],
  ["a red commit status", [{ state: "ERROR" }], "failed"],
  ["a cancelled one", [{ conclusion: "CANCELLED", status: "COMPLETED" }], "failed"]
])("CI with %s", (_name, checks, state) => {
  expect(ciOf(checks)).toBe(state);
});

test("the open pull request of the branch is used again instead of opening a second one", async () => {
  answers = { "pr list": [null, `[${pull()}]`] };

  const [, opened] = await host().openPullRequest(NEW);

  expect(opened?.url).toBe(URL);
  expect(calls.some((args) => args[1] === "create")).toBe(false);
});

test("a pull request without checks waits a moment for them to appear", async () => {
  answers = { "pr create": [null, `${URL}\n`], "pr list": [null, "[]"], "pr view": [null, pull()] };
  time = Date.parse(CREATED) + 1000;
  expect((await host().openPullRequest(NEW))[1]?.ci).toBe("pending");

  time += 10 * 60_000;
  expect((await host().pullRequest(URL))[1]?.ci).toBe("none");
});

test("merging uses a method the repository allows and only the commit that was checked", async () => {
  answers = {
    "api repos/acme/shop": [null, '{"allow_squash_merge":false,"allow_merge_commit":true}'],
    "pr merge": [null, ""]
  };

  await host().merge("acme/shop", URL, "abc");

  expect(calls.at(-1)).toEqual(["pr", "merge", URL, "--merge", "--match-head-commit", "abc"]);
});

test.each([
  ["error connecting to api.github.com", true],
  ["HTTP 502: Bad Gateway", true],
  ["HTTP 404: Not Found", false],
  ["GraphQL: Base branch was modified", false]
])("%s is worth waiting for: %s", async (message, isRetryable) => {
  answers = { "pr view": refused(message) };

  expect((await host().pullRequest(URL))[0]?.isRetryable).toBe(isRetryable);
});

test.each([
  ["CLEAN", true],
  ["BLOCKED", false],
  ["BEHIND", false],
  ["UNSTABLE", false],
  ["UNKNOWN", false],
  [undefined, false]
])("GitHub's state %s of a pull request", async (mergeStateStatus, isClean) => {
  answers["pr view"] = [null, pull({ baseRefName: "main", mergeStateStatus })];
  const [, found] = await host().pullRequest(URL);
  expect(found).toMatchObject({ base: "main", isClean });
});

test("a merge that is no longer allowed is not asked for", async () => {
  answers = { "api repos/acme/shop": [null, JSON.stringify({ allow_squash_merge: true })], "pr merge": [null, ""] };
  const [error] = await host().merge("acme/shop", URL, "abc", () => false);
  expect(error?.code).toBe("validation");
  expect(calls.filter(([command]) => command === "pr")).toEqual([]);
});
