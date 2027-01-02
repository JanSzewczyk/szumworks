import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { sandboxWrapper, secretFolders } from "#adapters/command-sandbox";
import { runCommand } from "#catalog/command";

let root: string;
let server: Server;
let port: number;

function at(...parts: Array<string>): string {
  return path.join(root, ...parts);
}

beforeEach(async () => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), "szumworks-sandbox-")));
  for (const folder of ["home/.ssh", "home/.npm", "data/worktrees/run", "data/worktrees/other", "project/.git"]) {
    mkdirSync(at(folder), { recursive: true });
  }
  writeFileSync(at("home/.ssh/id"), "PRIVATE");
  writeFileSync(at("data/szumworks.db"), "PRIVATE");
  writeFileSync(at("data/worktrees/other/file"), "PRIVATE");
  writeFileSync(at("project/file"), "PRIVATE");
  writeFileSync(at("project/.git/HEAD"), "public");
  server = createServer((_request, response) => response.end("PRIVATE"));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  ({ port } = server.address() as AddressInfo);
});

afterEach(() => {
  server.close();
  rmSync(root, { force: true, recursive: true });
});

function run(command: string) {
  const worktree = at("data/worktrees/run");
  const paths = { dataDir: at("data"), project: at("project"), worktree };
  return runCommand(command, {
    cwd: worktree,
    env: { ...process.env, ROOT: root },
    signal: new AbortController().signal,
    timeoutMs: 20_000,
    wrapper: sandboxWrapper(paths, { home: at("home"), port })
  });
}

test("closes Claude's folder also when it was moved, with the session logs in it", () => {
  expect(secretFolders("/home/u", "/data/claude")).toEqual(expect.arrayContaining(["/home/u/.claude", "/data/claude"]));
  expect(secretFolders("/home/u", "")).not.toContain("");
});

test("outside macOS a command runs as it is", () => {
  const paths = { dataDir: "/data", project: "/project", worktree: "/data/worktrees/run" };

  expect(sandboxWrapper(paths, { platform: "linux", port: 4310 })).toEqual([]);
});

describe.runIf(process.platform === "darwin")("on macOS", () => {
  test("a command works in its checkout, reads the history and fills the package cache", async () => {
    const result = await run(
      'echo ok > out.txt && cat "$ROOT/project/.git/HEAD" && echo x > "$ROOT/home/.npm/cache" && node -e "console.log(1)"'
    );

    expect(result).toMatchObject({ exitCode: 0, output: "public1\n" });
  });

  test.each([
    ["read a key", 'cat "$ROOT/home/.ssh/id"'],
    ["read the app's database", 'cat "$ROOT/data/szumworks.db"'],
    ["read a file of the user's own checkout", 'cat "$ROOT/project/file"'],
    ["read another checkout", 'cat "$ROOT/data/worktrees/other/file"'],
    ["call the app", "curl -sS -m 5 http://127.0.0.1:$PORT_UNDER_TEST/"]
  ])("a command cannot %s", async (_name, command) => {
    const result = await run(command.replace("$PORT_UNDER_TEST", String(port)));

    expect(result.exitCode).not.toBe(0);
    expect(result.output).not.toContain("PRIVATE");
  });

  test.each(["home/.zshrc", "project/file", "data/worktrees/other/new", "data/worktrees/run/.git"])(
    "a command cannot write %s",
    async (file) => {
      const before = existsSync(at(file));

      const result = await run(`echo changed > "$ROOT/${file}"`);

      expect(result.exitCode).not.toBe(0);
      expect(existsSync(at(file))).toBe(before);
    }
  );
});
