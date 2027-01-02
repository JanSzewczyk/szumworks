import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { Project, ProjectInput } from "@szumworks/shared/schemas/project";
import { FolderState, ProjectStatus } from "@szumworks/shared/types/project";
import { expect, test } from "vitest";

import { rescanInput } from "./rescan";

const PROJECT: Project = {
  enabled: false,
  env: { URL: "http://localhost" },
  folderState: FolderState.OK,
  gateCommands: ["docker compose run --rm e2e"],
  id: "demo",
  lines: { ...DEFAULT_LINES, features: { enabled: true, level: 2 } },
  mainBranch: "main",
  modules: [
    {
      dependsOn: [],
      gateCommands: ["npm run lint"],
      implementer: null,
      name: "web",
      path: ".",
      profileId: "react",
      technology: "React"
    }
  ],
  name: "My demo",
  path: "/repos/demo",
  prepareCommand: "npm ci",
  remoteUrl: null,
  startCommand: "npm run dev",
  startUrl: "http://localhost:{port}",
  status: ProjectStatus.UNCHECKED
};

/** What the scan returns: it leaves the app's start empty and guesses the rest. */
const SCAN: ProjectInput = {
  enabled: true,
  env: { SKIP_ENV_VALIDATION: "true", URL: "" },
  gateCommands: ["npm run check"],
  lines: DEFAULT_LINES,
  mainBranch: "main",
  modules: [
    {
      dependsOn: [],
      gateCommands: ["pnpm run test"],
      implementer: null,
      name: "demo",
      path: ".",
      profileId: "nextjs",
      technology: "Next.js"
    }
  ],
  name: "demo",
  path: "/repos/demo",
  prepareCommand: "pnpm install --frozen-lockfile",
  startCommand: "",
  startUrl: ""
};

test("keeps how the app starts", () => {
  const { startCommand, startUrl } = rescanInput(PROJECT, SCAN);

  expect({ startCommand, startUrl }).toEqual({ startCommand: "npm run dev", startUrl: "http://localhost:{port}" });
});

test.each([[[]], [["npm run check"]]])("keeps the whole-repository gate when the scan guesses %j", (guess) => {
  const result = rescanInput(PROJECT, { ...SCAN, gateCommands: guess });

  expect(result.gateCommands).toEqual(["docker compose run --rm e2e"]);
});

test("proposes a whole-repository gate to a project without one", () => {
  const result = rescanInput({ ...PROJECT, gateCommands: [] }, SCAN);

  expect(result.gateCommands).toEqual(["npm run check"]);
});

test("takes the modules and the prepare command from the scan", () => {
  const result = rescanInput(PROJECT, SCAN);

  expect(result.modules).toEqual(SCAN.modules);
  expect(result.prepareCommand).toBe("pnpm install --frozen-lockfile");
});

test("keeps the name, the lines, the switch and the project's variables", () => {
  const { name, lines, enabled, env } = rescanInput(PROJECT, SCAN);

  expect({ enabled, env, lines, name }).toEqual({
    enabled: false,
    env: { SKIP_ENV_VALIDATION: "true", URL: "http://localhost" },
    lines: PROJECT.lines,
    name: "My demo"
  });
});
