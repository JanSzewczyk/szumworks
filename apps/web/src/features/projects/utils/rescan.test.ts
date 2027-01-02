import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { ModuleInput, ProjectInput } from "@szumworks/shared/schemas/project";
import { expect, test } from "vitest";

import { applyDifferences, rescanDifferences } from "./rescan";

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

/** What the scan returns: it leaves the app's start empty and guesses the rest. */
const SCAN: ProjectInput = {
  description: "",
  enabled: true,
  env: { URL: "" },
  gateCommands: ["npm run check"],
  lines: DEFAULT_LINES,
  mainBranch: "main",
  modules: [{ ...WEB, name: "demo" }],
  name: "demo",
  path: "/repos/demo",
  prepareCommand: "npm ci",
  startCommand: "",
  startUrl: ""
};

function scanned(module: Partial<ModuleInput>, project: Partial<ProjectInput> = {}): ProjectInput {
  return { ...SCAN, modules: [{ ...WEB, name: "demo", ...module }], ...project };
}

/** What the dialog saves when nobody touches a checkbox. */
function accepted(project: ProjectInput, scan: ProjectInput): ProjectInput {
  return applyDifferences(
    project,
    rescanDifferences(project, scan).filter((difference) => difference.chosen)
  );
}

test("finds nothing where only what the scan cannot know differs", () => {
  expect(rescanDifferences(PROJECT, SCAN)).toEqual([]);
});

test("the same commands in another order are no difference", () => {
  const scan = scanned({ gateCommands: ["npm run e2e", "npm run test", "npm run type-check"] });

  expect(rescanDifferences(PROJECT, scan)).toEqual([]);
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

test("replaces another variant of a script in place", () => {
  const scan = scanned({ gateCommands: ["npm run type-check", "npm run test:unit"] });

  const differences = rescanDifferences(PROJECT, scan);

  expect(differences.map(({ title, from, to, chosen }) => ({ chosen, from, title, to }))).toEqual([
    { chosen: true, from: "npm run test", title: "commandChanged", to: "npm run test:unit" },
    { chosen: false, from: "npm run e2e", title: "commandMissing", to: null }
  ]);
  expect(accepted(PROJECT, scan).modules[0]?.gateCommands).toEqual([
    "npm run type-check",
    "npm run test:unit",
    "npm run e2e"
  ]);
});

test.each([
  { current: ["npm run test:storybook"], found: ["npm run test:unit"] },
  { current: ["npm run test:e2e"], found: ["npm run test"] }
])("does not take $found for another way to run $current", ({ current, found }) => {
  const project = { ...PROJECT, modules: [{ ...WEB, gateCommands: current }] };

  expect(accepted(project, scanned({ gateCommands: found })).modules[0]?.gateCommands).toEqual(
    expect.arrayContaining([...current, ...found])
  );
});

test("matches a script with itself under another package manager, and leaves its variants alone", () => {
  const project = { ...PROJECT, modules: [{ ...WEB, gateCommands: ["npm run test:e2e", "npm run test"] }] };

  const result = accepted(project, scanned({ gateCommands: ["pnpm run test"] }));

  expect(result.modules[0]?.gateCommands).toEqual(["npm run test:e2e", "pnpm run test"]);
});

test("keeps a hand-written prepare command the scan has nothing for, unless chosen", () => {
  const scan = { ...SCAN, prepareCommand: "" };
  const differences = rescanDifferences(PROJECT, scan);

  expect(accepted(PROJECT, scan).prepareCommand).toBe("npm ci");
  expect(applyDifferences(PROJECT, differences).prepareCommand).toBe("");
});

test("proposes a whole-repository gate only to a project without one", () => {
  const result = accepted({ ...PROJECT, gateCommands: [] }, SCAN);

  expect(result.gateCommands).toEqual(["npm run check"]);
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

  const result = applyDifferences(PROJECT, rescanDifferences(PROJECT, { ...SCAN, modules: [api] }));

  expect(result.modules).toEqual([api]);
});

test("takes another technology and profile and keeps the module's name", () => {
  const result = accepted(PROJECT, scanned({ profileId: "nextjs", technology: "Next.js" }));

  expect(result.modules[0]).toEqual({ ...WEB, profileId: "nextjs", technology: "Next.js" });
});

test("says nothing of a technology the scan could not tell", () => {
  expect(rescanDifferences(PROJECT, scanned({ profileId: "other", technology: "unknown" }))).toEqual([]);
});

test.each([
  { chosen: true, current: [], found: ["packages/ui"] },
  { chosen: false, current: ["packages/ui"], found: [] }
])("chooses at first dependencies $found over $current: $chosen", ({ current, found, chosen }) => {
  const project = { ...PROJECT, modules: [{ ...WEB, dependsOn: current }] };

  const [difference] = rescanDifferences(project, scanned({ dependsOn: found }));

  expect(difference).toMatchObject({ chosen, title: "dependsOn" });
});

test("takes who implements from the scan", () => {
  expect(accepted(PROJECT, scanned({ implementer: "react-dev" })).modules[0]?.implementer).toBe("react-dev");
});
