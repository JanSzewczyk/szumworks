import { realpathSync } from "node:fs";
import path from "node:path";
import { Permission } from "@szumworks/shared/types/team";

/** The disk of a Mac does not tell `.ENV` from `.env`, so paths are compared without case. */
function fold(value: string): string {
  return value.toLowerCase();
}

/** Both paths absolute and free of links. */
function isInside(root: string, target: string): boolean {
  const relative = path.relative(fold(root), fold(target));
  return relative === "" || !(relative.startsWith("..") || path.isAbsolute(relative));
}

/** Where a path really leads, also when its last parts do not exist yet. */
function realPath(target: string): string {
  const missing: Array<string> = [];
  let current = path.resolve(target);
  for (;;) {
    try {
      return path.join(realpathSync(current), ...missing);
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return path.resolve(target);
      missing.unshift(path.basename(current));
      current = parent;
    }
  }
}

/** Files no member may change, whatever its role: CI, secrets, permissions and git's own data. */
function isProtected(file: string): boolean {
  const parts = fold(file).split("/");
  const name = parts.at(-1) ?? "";
  return (
    fold(file).startsWith(".github/workflows/") ||
    parts.includes(".claude") ||
    parts.includes(".git") ||
    name.startsWith(".env") ||
    name === ".mcp.json"
  );
}

const TEST_FOLDER = /(^|\/)(tests?|__tests__|__mocks__|__fixtures__|__snapshots__|e2e|fixtures)\//i;
const TEST_FILE = /((\.|-)(test|tests|spec|stories|cy|e2e)\.[a-z]+|(^|\/)(test_[^/]+|[^/]+_test|conftest)\.[a-z]+)$/i;

export function isTestFile(file: string): boolean {
  return TEST_FOLDER.test(file) || TEST_FILE.test(file);
}

/** Written by the package manager at the root, also when a dependency is added in one module. */
const LOCK_FILES = new Set(["bun.lock", "package-lock.json", "pnpm-lock.yaml", "poetry.lock", "uv.lock", "yarn.lock"]);

export type ChangeRules = {
  permissions: ReadonlyArray<Permission>;
  /** Folders of the modules in scope, relative to the repository. `.` is all of it. */
  folders: ReadonlyArray<string>;
  /** Folders inside them that only the server writes, such as the documents the user approved. */
  closed?: ReadonlyArray<string>;
};

function inFolders(file: string, folders: ReadonlyArray<string>): boolean {
  return folders.some((folder) => folder === "." || isInside(path.join("/", folder), path.join("/", file)));
}

/** Whether a member may change a file, given relative to the repository. */
export function mayChange(file: string, { closed = [], folders, permissions }: ChangeRules): boolean {
  if (isProtected(file) || (closed.length > 0 && inFolders(file, closed))) return false;
  const canEditCode = permissions.includes(Permission.EDIT_CODE);
  if (canEditCode && LOCK_FILES.has(path.basename(file))) return true;
  if (!inFolders(file, folders)) return false;
  return canEditCode || (permissions.includes(Permission.EDIT_TESTS) && isTestFile(file));
}

/** Tools a session is given at all. Anything else, such as subagents and the web, does not exist for it. */
export function toolsFor(permissions: ReadonlyArray<Permission>): Array<string> {
  const canEdit = permissions.includes(Permission.EDIT_CODE) || permissions.includes(Permission.EDIT_TESTS);
  return [
    "Read",
    "Glob",
    "Grep",
    "Skill",
    ...(permissions.includes(Permission.RUN_COMMANDS) ? ["Bash"] : []),
    ...(canEdit ? ["Edit", "Write"] : [])
  ];
}

export type Verdict = { allowed: true } | { allowed: false; reason: string };

export type AccessOptions = ChangeRules & {
  /** Checkout the session works in. */
  worktree: string;
  /** Folders outside it that may be read, such as the plugins'. */
  readable: ReadonlyArray<string>;
  /** Tools of the server that this session was given, by the names it uses. */
  appTools?: ReadonlyArray<string>;
};

const ALLOWED: Verdict = { allowed: true };

function refuse(reason: string): Verdict {
  return { allowed: false, reason };
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/**
 * Publishing belongs to the server. The session has no credentials either way; this says why at once.
 * An option's value cannot start with a dash, so a command is read in one way only and in linear time.
 */
const PUBLISHES = /(^|[\s;&|(`])(gh|git\s+(-\S+\s+([^-\s]\S*\s+)?)*(push|remote|credential))(\s|$)/;

export function publishes(command: string): boolean {
  return PUBLISHES.test(command);
}

export const PUBLISHING_REFUSED = "The server pushes the branch and opens the pull request after the user's approval.";

/** Folders a search pattern starts from: everything before its first wildcard. */
function patternRoot(pattern: string): string {
  const fixed = pattern.split("/");
  const wildcard = fixed.findIndex((part) => /[*?[{]/.test(part));
  return fixed.slice(0, wildcard === -1 ? undefined : wildcard).join("/") || (pattern.startsWith("/") ? "/" : ".");
}

/**
 * Decides every tool call of a session. What it does not know is refused. The reasons go back to the model, so
 * they are in English like the rest of its instructions.
 */
export function createAccess(options: AccessOptions) {
  const worktree = realPath(options.worktree);
  const readable = [worktree, ...options.readable.map(realPath)];
  const tools = new Set(toolsFor(options.permissions));

  function read(target: string): Verdict {
    const real = realPath(path.resolve(worktree, target));
    return readable.some((root) => isInside(root, real))
      ? ALLOWED
      : refuse(`You can read only this repository checkout and your skills, not ${target}.`);
  }

  function search(input: Record<string, unknown>, patterns: Array<unknown>): Verdict {
    const base = text(input.path) ?? ".";
    const targets = patterns.flatMap((pattern) => {
      const value = text(pattern);
      return value ? [path.resolve(worktree, base, patternRoot(value))] : [];
    });
    return [base, ...targets].map(read).find((verdict) => !verdict.allowed) ?? ALLOWED;
  }

  function change(target: string): Verdict {
    const real = realPath(path.resolve(worktree, target));
    if (!isInside(worktree, real)) return refuse(`You can change files only in this repository checkout.`);
    const file = path.relative(worktree, real);
    const isClosed = options.closed?.length && inFolders(file, options.closed);
    if (isProtected(file) || isClosed) return refuse(`${file} is protected. Only the user changes it.`);
    if (mayChange(file, options)) return ALLOWED;
    return refuse(
      options.permissions.includes(Permission.EDIT_CODE)
        ? `${file} is outside your modules: ${options.folders.join(", ")}.`
        : `${file} is not a test in your modules. Report the problem instead of changing the product code.`
    );
  }

  function command(input: Record<string, unknown>): Verdict {
    const line = text(input.command) ?? "";
    if (input.dangerouslyDisableSandbox) return refuse("Commands run only in the sandbox.");
    return publishes(line) ? refuse(PUBLISHING_REFUSED) : ALLOWED;
  }

  return function decide(tool: string, input: Record<string, unknown>): Verdict {
    /** How a session hands in its result. */
    if (tool === "StructuredOutput") return ALLOWED;
    if (options.appTools?.includes(tool)) return ALLOWED;
    if (!tools.has(tool)) return refuse(`Your role does not have the ${tool} tool.`);
    switch (tool) {
      case "Read":
        return read(text(input.file_path) ?? "");
      case "Glob":
        return search(input, [input.pattern]);
      case "Grep":
        return search(input, [input.glob]);
      case "Edit":
      case "Write":
        return change(text(input.file_path) ?? "");
      case "Bash":
        return command(input);
      case "Skill":
        return ALLOWED;
      default:
        return refuse(`The ${tool} tool is not available here.`);
    }
  };
}
