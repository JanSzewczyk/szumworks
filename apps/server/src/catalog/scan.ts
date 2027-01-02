import path from "node:path";
import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import { categorizeServiceError, type Result } from "@szumworks/shared/lib/service-error";
import type { Profile } from "@szumworks/shared/schemas/profile";
import type { ModuleInput, ProjectInput } from "@szumworks/shared/schemas/project";
import i18next from "i18next";
import { parse as parseToml } from "smol-toml";
import { parse as parseYaml } from "yaml";

import { ProfileId } from "#catalog/profiles";

/** The files of one commit. */
export type Tree = {
  files: Array<string>;
  read(file: string): Promise<string>;
};

type PackageJson = {
  name?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  workspaces?: Array<string> | { packages?: Array<string> };
};

type Pyproject = {
  project?: { name?: string; dependencies?: Array<string> };
  "dependency-groups"?: Record<string, Array<unknown>>;
};

type Manifests = {
  dir: string;
  packageJson: PackageJson | null;
  pyproject: Pyproject | null;
  makeTargets: Array<string>;
};

/** Folders whose manifests are sample or test data rather than modules of the repository. */
const IGNORED_DIRS = /(^|\/)(node_modules|fixtures|__fixtures__|templates|examples?|testdata)(\/|$)/;

const LOCKFILES = [
  { file: "package-lock.json", install: "npm ci", run: "npm run" },
  { file: "pnpm-lock.yaml", install: "pnpm install --frozen-lockfile", run: "pnpm run" },
  { file: "yarn.lock", install: "yarn install --immutable", run: "yarn run" },
  { file: "bun.lock", install: "bun install --frozen-lockfile", run: "bun run" }
];

function join(dir: string, file: string): string {
  return dir === "." ? file : `${dir}/${file}`;
}

async function readManifests(tree: Tree, files: Set<string>, dir: string): Promise<Manifests> {
  async function read(name: string): Promise<string | null> {
    return files.has(join(dir, name)) ? tree.read(join(dir, name)) : null;
  }
  const [packageJson, pyproject, makefile] = await Promise.all([
    read("package.json"),
    read("pyproject.toml"),
    read("Makefile")
  ]);
  return {
    dir,
    makeTargets: [...(makefile ?? "").matchAll(/^([A-Za-z][\w-]*)\s*:(?!=)/gm)].map((match) => match[1] ?? ""),
    packageJson: packageJson ? (JSON.parse(packageJson) as PackageJson) : null,
    pyproject: pyproject ? (parseToml(pyproject) as Pyproject) : null
  };
}

async function workspaceGlobs(tree: Tree, files: Set<string>, root: Manifests): Promise<Array<string>> {
  if (files.has("pnpm-workspace.yaml")) {
    const workspace = parseYaml(await tree.read("pnpm-workspace.yaml")) as { packages?: Array<string> } | null;
    return workspace?.packages ?? [];
  }
  const workspaces = root.packageJson?.workspaces;
  return Array.isArray(workspaces) ? workspaces : (workspaces?.packages ?? []);
}

function matches(dir: string, globs: Array<string>): boolean {
  const clean = globs.map((glob) => glob.replace(/^\.\//, "").replace(/\/$/, ""));
  const excluded = clean.filter((glob) => glob.startsWith("!")).map((glob) => glob.slice(1));
  return (
    clean.some((glob) => !glob.startsWith("!") && path.posix.matchesGlob(dir, glob)) &&
    !excluded.some((glob) => path.posix.matchesGlob(dir, glob))
  );
}

function dirsWith(files: Array<string>, name: string): Array<string> {
  return files.filter((file) => file.endsWith(`/${name}`)).map((file) => path.posix.dirname(file));
}

async function moduleDirs(tree: Tree, files: Set<string>, root: Manifests): Promise<Array<string>> {
  const globs = await workspaceGlobs(tree, files, root);
  const packages = dirsWith(tree.files, "package.json").filter((dir) => matches(dir, globs));
  const python = dirsWith(tree.files, "pyproject.toml").filter((dir) => !IGNORED_DIRS.test(dir));
  const nx = files.has("nx.json") ? dirsWith(tree.files, "project.json").filter((dir) => !IGNORED_DIRS.test(dir)) : [];
  const found = [...new Set([...packages, ...python, ...nx])].sort((a, b) => a.localeCompare(b));

  /** A root that only holds workspaces is not a module; one with its own code is. */
  const rootIsModule = found.length === 0 || (packages.length === 0 && (root.packageJson || root.pyproject));
  return rootIsModule ? [".", ...found] : found;
}

function pythonDependencies(pyproject: Pyproject): Array<string> {
  const groups = Object.values(pyproject["dependency-groups"] ?? {}).flat();
  return [...(pyproject.project?.dependencies ?? []), ...groups]
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => (entry.match(/^[A-Za-z0-9_.-]+/)?.[0] ?? "").toLowerCase());
}

function nodeDependencies(packageJson: PackageJson | null): Record<string, string> {
  return { ...packageJson?.dependencies, ...packageJson?.devDependencies };
}

function detectTechnology(manifests: Manifests, files: Set<string>): { technology: string; profileId: string } {
  if (manifests.pyproject) {
    const fastapi = pythonDependencies(manifests.pyproject).includes("fastapi");
    return { profileId: ProfileId.PYTHON, technology: fastapi ? "Python, FastAPI" : "Python" };
  }
  if (!manifests.packageJson)
    return { profileId: ProfileId.OTHER, technology: i18next.t("profiles:unknownTechnology") };

  const dependencies = nodeDependencies(manifests.packageJson);
  if (dependencies.next) return { profileId: ProfileId.NEXTJS, technology: "Next.js" };
  if (dependencies.react) return { profileId: ProfileId.REACT, technology: "React" };
  const typescript = dependencies.typescript || files.has(join(manifests.dir, "tsconfig.json"));
  const server = ["hono", "express", "fastify", "@nestjs/core"].some((name) => dependencies[name]);
  if (server) return { profileId: ProfileId.TYPESCRIPT, technology: "Node.js" };
  return { profileId: ProfileId.TYPESCRIPT, technology: typescript ? "TypeScript" : "JavaScript" };
}

function gateCommands(manifests: Manifests, profile: Profile | undefined, runScript: string): Array<string> {
  /** A `make check` target is the repository's own definition of its gate. */
  if (manifests.makeTargets.includes("check")) return ["make check"];

  if (manifests.pyproject) {
    const dependencies = pythonDependencies(manifests.pyproject);
    return [
      dependencies.includes("ruff") ? "uv run ruff check ." : null,
      dependencies.includes("mypy") ? "uv run mypy ." : null,
      dependencies.includes("pytest") ? "uv run pytest" : null
    ].filter((command) => command !== null);
  }

  const scripts = manifests.packageJson?.scripts ?? {};
  return (profile?.gateScripts ?? []).flatMap((alternatives) => {
    const script = alternatives.find((name) => scripts[name]);
    return script ? [`${runScript} ${script}`] : [];
  });
}

function prepareCommand(files: Set<string>, dirs: Array<string>): string {
  const node = LOCKFILES.filter((lock) => files.has(lock.file)).slice(0, 1);
  const python = [".", ...dirs]
    .filter((dir, index, all) => all.indexOf(dir) === index && files.has(join(dir, "uv.lock")))
    .map((dir) => (dir === "." ? "uv sync --locked" : `uv sync --locked --directory ${dir}`));
  return [...node.map((lock) => lock.install), ...python].join(" && ");
}

async function capabilityImplementers(tree: Tree, files: Set<string>): Promise<Map<string, string>> {
  if (!files.has("specs/capabilities.yml")) return new Map();
  const capabilities = parseYaml(await tree.read("specs/capabilities.yml")) as {
    projects?: Array<{ name?: string; path?: string }>;
    implementation?: { projects?: Record<string, string> };
  } | null;
  const implementers = capabilities?.implementation?.projects ?? {};
  return new Map(
    (capabilities?.projects ?? []).flatMap((project) => {
      const base = project.name ? implementers[project.name] : undefined;
      return project.path && base ? [[project.path, base] as const] : [];
    })
  );
}

export type ScanOptions = {
  /** Absolute path of the repository. */
  root: string;
  mainBranch: string;
  profiles: Array<Profile>;
};

/** Proposes a project from the files of one commit; the user corrects it in the form. */
export async function scanTree(tree: Tree, options: ScanOptions): Promise<Result<ProjectInput>> {
  try {
    const files = new Set(tree.files);
    const root = await readManifests(tree, files, ".");
    const dirs = await moduleDirs(tree, files, root);
    const manifests = await Promise.all(dirs.map((dir) => readManifests(tree, files, dir)));
    const implementers = await capabilityImplementers(tree, files);
    const runScript = LOCKFILES.find((lock) => files.has(lock.file))?.run ?? "npm run";
    const repositoryName = path.basename(options.root);

    const names = manifests.map(
      (module) =>
        module.packageJson?.name ??
        module.pyproject?.project?.name ??
        (module.dir === "." ? repositoryName : path.posix.basename(module.dir))
    );

    const modules: Array<ModuleInput> = manifests.map((module, index) => {
      const { technology, profileId } = detectTechnology(module, files);
      const profile = options.profiles.find((candidate) => candidate.id === profileId);
      const dependencies = Object.keys(nodeDependencies(module.packageJson));
      return {
        agents: {},
        dependsOn: dirs.filter((_dir, other) => other !== index && dependencies.includes(names[other] ?? "")),
        gateCommands: gateCommands(module, profile, runScript),
        implementer: implementers.get(module.dir) ?? null,
        name: names[index] ?? module.dir,
        path: module.dir,
        profileId,
        technology
      };
    });

    const validatesEnv = manifests.some((module) =>
      Object.keys(nodeDependencies(module.packageJson)).some((name) => name.startsWith("@t3-oss/env"))
    );

    return [
      null,
      {
        description: "",
        enabled: true,
        env: validatesEnv ? { SKIP_ENV_VALIDATION: "true" } : {},
        gateCommands: !dirs.includes(".") && root.packageJson?.scripts?.check ? [`${runScript} check`] : [],
        lines: DEFAULT_LINES,
        mainBranch: options.mainBranch,
        modules,
        name: repositoryName,
        path: options.root,
        prepareCommand: prepareCommand(files, dirs),
        startCommand: "",
        startUrl: ""
      }
    ];
  } catch (error) {
    return [categorizeServiceError(error, "Repository scan"), null];
  }
}
