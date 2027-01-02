import { homedir } from "node:os";
import path from "node:path";

export type SandboxPaths = {
  /** Checkout the command works in. */
  worktree: string;
  /** The user's repository the checkout belongs to. */
  project: string;
  dataDir: string;
  /** Other folders it must not read, such as the repository a trial was made from. */
  hidden?: ReadonlyArray<string>;
};

/** Package managers keep their caches here; the rest of the home folder is not written by a build. */
const WRITABLE_IN_HOME = [
  ".bun",
  ".cache",
  ".cargo",
  ".gradle",
  ".local/share",
  ".m2",
  ".node-gyp",
  ".npm",
  ".pnpm-store",
  ".yarn",
  "Library/Caches",
  "Library/pnpm"
];

const SECRET_IN_HOME = [
  ".aws",
  ".azure",
  ".claude",
  ".claude.json",
  ".config/gcloud",
  ".config/gh",
  ".docker",
  ".git-credentials",
  ".gnupg",
  ".kube",
  ".netrc",
  ".ssh",
  "Library/Keychains"
];

/** `configDir` is where Claude Code keeps its sign-in and session logs when it was moved out of the home folder. */
export function secretFolders(home = homedir(), configDir = process.env.CLAUDE_CONFIG_DIR): Array<string> {
  const folders = SECRET_IN_HOME.map((name) => path.join(home, name));
  return configDir ? [...folders, path.resolve(configDir)] : folders;
}

function subpaths(folders: ReadonlyArray<string>): string {
  return folders.map((folder) => `(subpath ${JSON.stringify(folder)})`).join(" ");
}

/** The folders from the data folder down to the checkout, without the checkout itself. */
function foldersAbove(worktree: string, dataDir: string): Array<string> {
  const between: Array<string> = [];
  let current = path.dirname(worktree);
  while (current.startsWith(`${dataDir}${path.sep}`)) {
    between.push(current);
    current = path.dirname(current);
  }
  return [dataDir, ...between];
}

/**
 * The gate runs code an agent has just written, so on macOS its commands run in the system's sandbox: no writing
 * outside the checkout, no reading of credentials or of the app's data, no calls to the app itself. Elsewhere the
 * commands run as they are; unattended work there belongs in a container. The last matching rule wins.
 */
export function sandboxWrapper(
  { worktree, project, dataDir, hidden = [] }: SandboxPaths,
  { port, platform = process.platform, home = homedir() }: { port: number; platform?: string; home?: string }
): Array<string> {
  if (platform !== "darwin") return [];
  const profile = [
    "(version 1)",
    "(allow default)",
    `(deny file-write* ${subpaths([home, project, dataDir])})`,
    `(allow file-write* ${subpaths(WRITABLE_IN_HOME.map((name) => path.join(home, name)))})`,
    /** The user's checkout holds files git does not know, such as `.env`; its history is enough for a build. */
    `(deny file-read-data ${subpaths([...hidden, project, dataDir, ...secretFolders(home)])})`,
    `(allow file-read-data ${subpaths([path.join(project, ".git")])})`,
    /** Listing the folders above the checkout is how a shell finds out where it is. */
    `(allow file-read-data ${foldersAbove(worktree, dataDir)
      .map((folder) => `(literal ${JSON.stringify(folder)})`)
      .join(" ")})`,
    `(allow file-read* file-read-data file-write* ${subpaths([worktree])})`,
    /** Points at the repository; another target would make the server's git read a configuration of the agent. */
    `(deny file-write* (literal ${JSON.stringify(path.join(worktree, ".git"))}))`,
    `(deny network-outbound (remote ip "localhost:${port}"))`,
    '(deny mach-lookup (global-name "com.apple.SecurityServer") (global-name "com.apple.securityd.xpc"))'
  ].join("\n");
  return ["/usr/bin/sandbox-exec", "-p", profile];
}
