import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { ModuleInput, ProjectInput, ScanSource } from "@szumworks/shared/schemas/project";
import { expect, test } from "vitest";

import { applyDifferences, type Difference, rescanDifferences } from "./rescan";

const WEB: ModuleInput = {
  agents: {},
  dependsOn: [],
  gateCommands: ["npm run type-check", "npm run test", "npm run e2e"],
  implementer: null,
  name: "My web",
  path: ".",
  profileId: "react",
  technology: "React"
};

const PROJECT: ProjectInput = {
  description: "A demo shop",
  enabled: false,
  env: { URL: "http://localhost" },
  gateCommands: ["docker compose run --rm e2e"],
  lines: { ...DEFAULT_LINES, features: { enabled: true, level: 1 } },
  mainBranch: "main",
  modules: [WEB],
  name: "My demo",
  path: "/repos/demo",
  prepareCommand: "npm ci",
  startCommand: "npm run dev",
  startUrl: "http://localhost:{port}"
};

/** What the scan returns of the same repository. */
const SCAN: ProjectInput = {
  description: "",
  enabled: true,
  env: { URL: "" },
  gateCommands: PROJECT.gateCommands,
  lines: DEFAULT_LINES,
  mainBranch: "main",
  modules: [{ ...WEB, name: "demo" }],
  name: "demo",
  path: "/repos/demo",
  prepareCommand: "npm ci",
  startCommand: "npm run dev",
  startUrl: "http://localhost:{port}"
};

function scanned(module: Partial<ModuleInput>, project: Partial<ProjectInput> = {}): ProjectInput {
  return { ...SCAN, modules: [{ ...WEB, name: "demo", ...module }], ...project };
}

function compare(project: ProjectInput, input: ProjectInput, sources: Array<ScanSource> = []): Array<Difference> {
  return rescanDifferences(project, { input, sources });
}

/** Where the scan read a command of the module, and which one it stands in for. */
function gateSource(value: string, replaces: string | null = null): ScanSource {
  return { field: "gate", file: "package.json", line: 12, module: ".", replaces, value };
}

/** What the dialog saves when nobody touches a checkbox. */
function accepted(project: ProjectInput, scan: ProjectInput, sources: Array<ScanSource> = []): ProjectInput {
  return applyDifferences(
    project,
    compare(project, scan, sources).filter((difference) => difference.chosen)
  );
}

test("finds nothing where only what the scan cannot know differs", () => {
  expect(compare(PROJECT, SCAN)).toEqual([]);
});

test("the same commands in another order are no difference", () => {
  const scan = scanned({ gateCommands: ["npm run e2e", "npm run test", "npm run type-check"] });

  expect(compare(PROJECT, scan)).toEqual([]);
});

test("puts a new command where the scan has it", () => {
  const scan = scanned({ gateCommands: ["npm run type-check", "npm run lint", "npm run test"] });

  expect(accepted(PROJECT, scan).modules[0]?.gateCommands).toEqual([
    "npm run type-check",
    "npm run lint",
    "npm run test",
    "npm run e2e"
  ]);
});

test("replaces in place the command the scan names, and shows where the new one is from", () => {
  const scan = scanned({ gateCommands: ["npm run type-check", "pnpm vitest"] });
  const sources = [gateSource("npm run type-check"), gateSource("pnpm vitest", "npm run test")];

  const differences = compare(PROJECT, scan, sources);

  expect(differences.map(({ title, from, to, chosen, source }) => ({ chosen, from, source, title, to }))).toEqual([
    { chosen: true, from: "npm run test", source: "package.json:12", title: "commandChanged", to: "pnpm vitest" },
    { chosen: false, from: "npm run e2e", source: null, title: "commandMissing", to: null }
  ]);
  expect(accepted(PROJECT, scan, sources).modules[0]?.gateCommands).toEqual([
    "npm run type-check",
    "pnpm vitest",
    "npm run e2e"
  ]);
});

test.each([
  { reason: "the scan names none", source: gateSource("npm run test:unit") },
  { reason: "the scan still has the other", source: gateSource("npm run test:unit", "npm run type-check") },
  {
    reason: "it is of another module",
    source: { ...gateSource("npm run test:unit", "npm run test"), module: "apps/api" }
  }
])("adds a command instead of replacing one when $reason", ({ source }) => {
  const scan = scanned({ gateCommands: ["npm run type-check", "npm run test:unit"] });

  expect(accepted(PROJECT, scan, [source]).modules[0]?.gateCommands).toEqual(
    expect.arrayContaining(["npm run type-check", "npm run test", "npm run test:unit"])
  );
});

test("keeps a hand-written prepare command the scan has nothing for, unless chosen", () => {
  const scan = { ...SCAN, prepareCommand: "" };
  const differences = compare(PROJECT, scan);

  expect(accepted(PROJECT, scan).prepareCommand).toBe("npm ci");
  expect(applyDifferences(PROJECT, differences).prepareCommand).toBe("");
});

test("compares the gate of the whole repository and keeps what the scan did not find", () => {
  const result = accepted(PROJECT, { ...SCAN, gateCommands: ["npm run check"] });

  expect(result.gateCommands).toEqual(["npm run check", "docker compose run --rm e2e"]);
});

test("takes how the app starts only for a project without it", () => {
  const scan = { ...SCAN, startCommand: "make dev", startUrl: "http://localhost:8000" };
  const without = { ...PROJECT, startCommand: "", startUrl: "" };

  expect(accepted(without, scan)).toMatchObject({ startCommand: "make dev", startUrl: "http://localhost:8000" });
  expect(accepted(PROJECT, scan)).toMatchObject({ startCommand: "npm run dev", startUrl: "http://localhost:{port}" });
  expect(compare(PROJECT, scan).map(({ title, from, to }) => [title, from, to])).toEqual([
    ["startChanged", "npm run dev\nhttp://localhost:{port}", "make dev\nhttp://localhost:8000"]
  ]);
});

test("says nothing of an address the scan did not find", () => {
  expect(compare(PROJECT, { ...SCAN, startUrl: "" })).toEqual([]);
});

test("says nothing of a variable the scan only named", () => {
  expect(compare(PROJECT, { ...SCAN, env: { API_KEY: "" } })).toEqual([]);
});

test("adds a variable the project does not have and leaves the others", () => {
  const scan = { ...SCAN, env: { SKIP_ENV_VALIDATION: "true", URL: "" } };

  expect(accepted(PROJECT, scan).env).toEqual({ SKIP_ENV_VALIDATION: "true", URL: "http://localhost" });
});

test("adds a new module and keeps one the scan did not find", () => {
  const api = { ...WEB, gateCommands: ["uv run pytest"], name: "api", path: "apps/api" };
  const scan = { ...SCAN, modules: [api] };

  expect(accepted(PROJECT, scan).modules).toEqual([WEB, api]);
});

test("removes a module the scan did not find when chosen", () => {
  const api = { ...WEB, name: "api", path: "apps/api" };

  const result = applyDifferences(PROJECT, compare(PROJECT, { ...SCAN, modules: [api] }));

  expect(result.modules).toEqual([api]);
});

test("takes another technology and keeps the module's name", () => {
  const result = accepted(PROJECT, scanned({ technology: "Next.js" }));

  expect(result.modules[0]).toEqual({ ...WEB, technology: "Next.js" });
});

test("says nothing of a technology and agents the scan did not find", () => {
  const project = { ...PROJECT, modules: [{ ...WEB, agents: { developer: "web:dev" } }] };

  expect(compare(project, scanned({ agents: {}, technology: "" }))).toEqual([]);
});

test("takes the agents the scan chose and keeps those of other roles", () => {
  const project = { ...PROJECT, modules: [{ ...WEB, agents: { developer: "web:old", qa: "qa:all" } }] };
  const scan = scanned({ agents: { developer: "web:dev", tester: "web:test" } });

  expect(compare(project, scan).map(({ title, from, to }) => [title, from, to])).toEqual([
    ["agents", "web:old, qa:all", "web:dev, web:test, qa:all"]
  ]);
  expect(accepted(project, scan).modules[0]?.agents).toEqual({
    developer: "web:dev",
    qa: "qa:all",
    tester: "web:test"
  });
});

test.each([
  { chosen: true, current: [], found: ["packages/ui"] },
  { chosen: false, current: ["packages/ui"], found: [] }
])("chooses at first dependencies $found over $current: $chosen", ({ current, found, chosen }) => {
  const project = { ...PROJECT, modules: [{ ...WEB, dependsOn: current }] };

  const [difference] = compare(project, scanned({ dependsOn: found }));

  expect(difference).toMatchObject({ chosen, title: "dependsOn" });
});
