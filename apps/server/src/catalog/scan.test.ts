import { expect, test } from "vitest";

import { DEFAULT_PROFILES } from "./profiles.ts";
import { scanTree, type Tree } from "./scan.ts";

function tree(files: Record<string, string>): Tree {
  return {
    files: Object.keys(files),
    async read(file) {
      return files[file] ?? "";
    }
  };
}

const OPTIONS = { root: "/repos/demo", mainBranch: "main", profiles: DEFAULT_PROFILES };

async function scan(files: Record<string, string>) {
  const [error, proposal] = await scanTree(tree(files), OPTIONS);
  if (error) throw error;
  return proposal;
}

const json = JSON.stringify;

test("a plain repository is one module with its gate scripts", async () => {
  const proposal = await scan({
    "package.json": json({
      name: "app",
      scripts: { "type-check": "tsc", "biome:check": "biome check", "test:unit": "vitest", test: "vitest" },
      dependencies: { next: "16", "@t3-oss/env-nextjs": "1" }
    }),
    "package-lock.json": "{}"
  });

  expect(proposal.modules).toMatchObject([
    {
      path: ".",
      name: "app",
      technology: "Next.js",
      gateCommands: ["npm run type-check", "npm run biome:check", "npm run test:unit"]
    }
  ]);
  expect(proposal.prepareCommand).toBe("npm ci");
  expect(proposal.env).toEqual({ SKIP_ENV_VALIDATION: "true" });
  expect(proposal.gateCommands).toEqual([]);
});

test("npm workspaces and a Python folder make one module each", async () => {
  const proposal = await scan({
    "package.json": json({ workspaces: ["apps/studio", "packages/*"], scripts: { check: "nx run-many" } }),
    "package-lock.json": "{}",
    "apps/api/pyproject.toml": '[project]\nname = "api"\ndependencies = ["fastapi>=1"]\n',
    "apps/api/uv.lock": "",
    "apps/api/Makefile": "SHELL := bash\ncheck:\n\tuv run pytest\n",
    "apps/studio/package.json": json({
      name: "@demo/studio",
      scripts: { "type-check": "tsc" },
      dependencies: { next: "16", "@demo/client": "*" }
    }),
    "packages/client/package.json": json({
      name: "@demo/client",
      scripts: { test: "vitest", "generate:check": "node check.mjs", "type-check": "tsc" },
      devDependencies: { typescript: "7" }
    }),
    "tests/fixtures/sample/pyproject.toml": '[project]\nname = "fixture"\n',
    "specs/capabilities.yml": [
      "projects:",
      "  - { name: api, path: apps/api }",
      "implementation:",
      "  projects:",
      "    api: skill:python-team:run-python-task"
    ].join("\n")
  });

  expect(proposal.modules).toMatchObject([
    {
      path: "apps/api",
      name: "api",
      technology: "Python, FastAPI",
      gateCommands: ["make check"],
      implementer: "skill:python-team:run-python-task"
    },
    { path: "apps/studio", dependsOn: ["packages/client"] },
    {
      path: "packages/client",
      technology: "TypeScript",
      gateCommands: ["npm run generate:check", "npm run type-check", "npm run test"]
    }
  ]);
  expect(proposal.modules).toHaveLength(3);
  expect(proposal.prepareCommand).toBe("npm ci && uv sync --locked --directory apps/api");
  expect(proposal.gateCommands).toEqual(["npm run check"]);
});

test("pnpm workspaces are read with their exclusions, and scripts run through pnpm", async () => {
  const proposal = await scan({
    "package.json": json({ name: "root" }),
    "pnpm-workspace.yaml": "packages:\n  - 'packages/*'\n  - '!packages/skip'\n",
    "pnpm-lock.yaml": "",
    "packages/a/package.json": json({ name: "a", scripts: { lint: "eslint" } }),
    "packages/skip/package.json": json({ name: "skip" })
  });

  expect(proposal.modules).toMatchObject([{ path: "packages/a", gateCommands: ["pnpm run lint"] }]);
  expect(proposal.prepareCommand).toBe("pnpm install --frozen-lockfile");
});

test("a repository without a manifest is one module without a gate", async () => {
  const proposal = await scan({ "README.md": "" });

  expect(proposal.modules).toEqual([
    {
      path: ".",
      name: "demo",
      technology: "Nieznana",
      profileId: "other",
      gateCommands: [],
      dependsOn: [],
      implementer: null
    }
  ]);
  expect(proposal.prepareCommand).toBe("");
});

test("a broken manifest is an error, not an empty proposal", async () => {
  const [error, proposal] = await scanTree(tree({ "package.json": "{" }), OPTIONS);

  expect(proposal).toBeNull();
  expect(error?.message).toBe("Repository scan failed");
});
