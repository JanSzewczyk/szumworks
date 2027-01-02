import { expect, test } from "vitest";

import { defaultProfiles } from "#catalog/profiles";
import { scanTree, type Tree } from "#catalog/scan";

function tree(files: Record<string, string>): Tree {
  return {
    files: Object.keys(files),
    async read(file) {
      return files[file] ?? "";
    }
  };
}

const OPTIONS = { mainBranch: "main", profiles: defaultProfiles(), root: "/repos/demo" };

async function scan(files: Record<string, string>) {
  const [error, proposal] = await scanTree(tree(files), OPTIONS);
  if (error) throw error;
  return proposal;
}

const json = JSON.stringify;

test("a plain repository is one module with its gate scripts", async () => {
  const proposal = await scan({
    "package-lock.json": "{}",
    "package.json": json({
      dependencies: { "@t3-oss/env-nextjs": "1", next: "16" },
      name: "app",
      scripts: { "biome:check": "biome check", test: "vitest", "test:unit": "vitest", "type-check": "tsc" }
    })
  });

  expect(proposal.modules).toMatchObject([
    {
      gateCommands: ["npm run type-check", "npm run biome:check", "npm run test:unit"],
      name: "app",
      path: ".",
      technology: "Next.js"
    }
  ]);
  expect(proposal.prepareCommand).toBe("npm ci");
  expect(proposal.env).toEqual({ SKIP_ENV_VALIDATION: "true" });
  expect(proposal.gateCommands).toEqual([]);
});

test("npm workspaces and a Python folder make one module each", async () => {
  const proposal = await scan({
    "apps/api/Makefile": "SHELL := bash\ncheck:\n\tuv run pytest\n",
    "apps/api/pyproject.toml": '[project]\nname = "api"\ndependencies = ["fastapi>=1"]\n',
    "apps/api/uv.lock": "",
    "apps/studio/package.json": json({
      dependencies: { "@demo/client": "*", next: "16" },
      name: "@demo/studio",
      scripts: { "type-check": "tsc" }
    }),
    "package-lock.json": "{}",
    "package.json": json({ scripts: { check: "nx run-many" }, workspaces: ["apps/studio", "packages/*"] }),
    "packages/client/package.json": json({
      devDependencies: { typescript: "7" },
      name: "@demo/client",
      scripts: { "generate:check": "node check.mjs", test: "vitest", "type-check": "tsc" }
    }),
    "specs/capabilities.yml": [
      "projects:",
      "  - { name: api, path: apps/api }",
      "implementation:",
      "  projects:",
      "    api: skill:python-team:run-python-task"
    ].join("\n"),
    "tests/fixtures/sample/pyproject.toml": '[project]\nname = "fixture"\n'
  });

  expect(proposal.modules).toMatchObject([
    {
      gateCommands: ["make check"],
      implementer: "skill:python-team:run-python-task",
      name: "api",
      path: "apps/api",
      technology: "Python, FastAPI"
    },
    { dependsOn: ["packages/client"], path: "apps/studio" },
    {
      gateCommands: ["npm run generate:check", "npm run type-check", "npm run test"],
      path: "packages/client",
      technology: "TypeScript"
    }
  ]);
  expect(proposal.modules).toHaveLength(3);
  expect(proposal.prepareCommand).toBe("npm ci && uv sync --locked --directory apps/api");
  expect(proposal.gateCommands).toEqual(["npm run check"]);
});

test("pnpm workspaces are read with their exclusions, and scripts run through pnpm", async () => {
  const proposal = await scan({
    "package.json": json({ name: "root" }),
    "packages/a/package.json": json({ name: "a", scripts: { lint: "eslint" } }),
    "packages/skip/package.json": json({ name: "skip" }),
    "pnpm-lock.yaml": "",
    "pnpm-workspace.yaml": "packages:\n  - 'packages/*'\n  - '!packages/skip'\n"
  });

  expect(proposal.modules).toMatchObject([{ gateCommands: ["pnpm run lint"], path: "packages/a" }]);
  expect(proposal.prepareCommand).toBe("pnpm install --frozen-lockfile");
});

test("a repository without a manifest is one module without a gate", async () => {
  const proposal = await scan({ "README.md": "" });

  expect(proposal.modules).toEqual([
    {
      agents: {},
      dependsOn: [],
      gateCommands: [],
      implementer: null,
      name: "demo",
      path: ".",
      profileId: "other",
      technology: "Nieznana"
    }
  ]);
  expect(proposal.prepareCommand).toBe("");
});

test("a broken manifest is an error, not an empty proposal", async () => {
  const [error, proposal] = await scanTree(tree({ "package.json": "{" }), OPTIONS);

  expect(proposal).toBeNull();
  expect(error?.message).toBe("Repository scan failed");
});
