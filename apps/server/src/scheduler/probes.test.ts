import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import type { Project } from "@szumworks/shared/schemas/project";
import { expect, test } from "vitest";

import { repositorySlug } from "#scheduler/github";
import { createProbes } from "#scheduler/probes";

const PROJECT = { mainBranch: "main", remoteUrl: "git@github.com:me/app.git" } as Project;

type Answer = string | Error;

function probesWith(answers: Record<string, Answer>) {
  return createProbes({
    catalog: () => {
      throw new Error("not used");
    },
    gate: {} as never,
    gh: async (args): Promise<Result<string>> => {
      const command = args.join(" ");
      const answer = Object.entries(answers).find(([part]) => command.includes(part))?.[1];
      if (answer === undefined) throw new Error(`Unexpected: gh ${command}`);
      return answer instanceof Error
        ? [new ServiceError(ServiceErrorCode.UNAVAILABLE, answer.message), null]
        : [null, answer];
    },
    repository: {} as never,
    team: {} as never
  });
}

test.each([
  ["git@github.com:me/app.git", "me/app"],
  ["https://github.com/me/app", "me/app"],
  ["ssh://git@github.com/me/my.app.git", "me/my.app"],
  ["https://gitlab.com/me/app", null],
  [null, null]
])("reads the repository of %s", (url, slug) => {
  expect(repositorySlug(url)).toBe(slug);
});

test("judges a workflow by its latest run that says something", async () => {
  const probes = probesWith({
    "--workflow 1": JSON.stringify([
      { conclusion: "cancelled", databaseId: 11, event: "push", url: "u1" },
      { conclusion: "failure", databaseId: 12, event: "push", url: "u2" }
    ]),
    "--workflow 2": JSON.stringify([
      { conclusion: "failure", databaseId: 21, event: "pull_request", url: "fork" },
      { conclusion: "success", databaseId: 22, event: "push", url: "u3" },
      { conclusion: "failure", databaseId: 23, event: "push", url: "u4" }
    ]),
    "run view 12": JSON.stringify({ jobs: [] }),
    "workflow list": JSON.stringify([
      { id: 1, name: "CI", path: ".github/workflows/ci.yml" },
      { id: 2, name: "CodeQL", path: ".github/workflows/codeql.yml" },
      { id: 3, name: "Dependabot Updates", path: "dynamic/dependabot/dependabot-updates" }
    ])
  });

  const probe = await probes(PROJECT, "ci");

  expect(probe).toMatchObject({ finding: { description: "- CI: u2", priority: "high" }, outcome: "problem" });
});

function redCi(id: number, jobs: unknown) {
  return probesWith({
    "--workflow 1": JSON.stringify([{ conclusion: "failure", databaseId: id, event: "push", url: `u${id}` }]),
    "run view": typeof jobs === "string" ? new Error(jobs) : JSON.stringify({ jobs }),
    "workflow list": JSON.stringify([{ id: 1, name: "CI", path: ".github/workflows/ci.yml" }])
  })(PROJECT, "ci");
}

function problemOf(probe: Awaited<ReturnType<typeof redCi>>): string | undefined {
  return probe.outcome === "problem" ? probe.finding.problem : undefined;
}

test("names a red CI by what failed in it, not by the run", async () => {
  const lint = { conclusion: "failure", name: "Lint", steps: [{ conclusion: "failure", name: "biome" }] };
  const tests = { conclusion: "failure", name: "Tests", steps: [{ conclusion: "failure", name: "vitest" }] };
  const passed = { conclusion: "success", name: "Build", steps: [] };

  const first = problemOf(await redCi(1, [lint, passed, tests]));

  expect(first).toBeDefined();
  expect(problemOf(await redCi(2, [tests, lint]))).toBe(first);
  expect(problemOf(await redCi(3, [tests]))).not.toBe(first);
});

test("knows nothing about a red CI whose jobs cannot be read", async () => {
  expect((await redCi(1, "HTTP 502")).outcome).toBe("unknown");
});

test.each([
  ["no analysis found", "ok"],
  ["HTTP 403: Resource not accessible", "unknown"]
])("with no alerts and code scanning answering %s is %s", async (message, outcome) => {
  const probes = probesWith({ "code-scanning": new Error(message), "dependabot/alerts": "[]" });

  expect((await probes(PROJECT, "security")).outcome).toBe(outcome);
});

test("does not call the repository safe when Dependabot alerts cannot be read", async () => {
  const probes = probesWith({
    "code-scanning": "[]",
    "dependabot/alerts": new Error("Dependabot alerts are disabled for this repository.")
  });

  expect((await probes(PROJECT, "security")).outcome).toBe("unknown");
});

test("lists the waiting Dependabot pull requests", async () => {
  const probes = probesWith({ "pr list": JSON.stringify([{ number: 7, title: "bump zod", url: "u" }]) });

  expect(await probes(PROJECT, "dependabot")).toMatchObject({
    finding: { description: "- #7 bump zod u", title: "Czekające PR-y Dependabota: 1" }
  });
});

test.each([
  ["1234", "ok"],
  [new Error("HTTP 404: Not Found"), "unknown"]
])("with no Dependabot pull requests and the repository answering %s is %s", async (repository, outcome) => {
  const probes = probesWith({ "api repos/me/app --jq": repository, "pr list": "[]" });

  expect((await probes(PROJECT, "dependabot")).outcome).toBe(outcome);
});

test("cannot check a project without a GitHub remote", async () => {
  const probe = await probesWith({})({ ...PROJECT, remoteUrl: null }, "ci");

  expect(probe.outcome).toBe("unknown");
});

test("gives each finding the priority of its check", async () => {
  const github = probesWith({
    "code-scanning": "[]",
    "dependabot/alerts": JSON.stringify([{ html_url: "u", security_advisory: { severity: "high", summary: "xss" } }]),
    "pr list": JSON.stringify([{ number: 7, title: "bump zod", url: "u" }])
  });
  const member = { baseMissing: true, settings: { base: { kind: "agent", ref: "gone" }, name: "Ada" } };
  const local = createProbes({
    catalog: () => ({ entries: [], sources: [], unreadPlugins: [] }) as never,
    gate: { start: async () => [null, {}], wait: async () => undefined } as never,
    gh: async () => {
      throw new Error("not used");
    },
    repository: { latestRun: () => [null, { commit: "abcdef1", status: "failed", steps: [] }] } as never,
    team: { team: () => [null, [member]] } as never
  });
  const offline = { ...PROJECT, id: "p", name: "app", path: "/nowhere", remoteUrl: null };

  expect(await github(PROJECT, "security")).toMatchObject({ finding: { priority: "high" } });
  expect(await github(PROJECT, "dependabot")).toMatchObject({ finding: { priority: "medium" } });
  expect(await local(offline, "gate")).toMatchObject({ finding: { priority: "high" } });
  expect(await local(offline, "names")).toMatchObject({ finding: { priority: "low" } });
});
