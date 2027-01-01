import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ROLE_PERMISSIONS } from "@szumworks/shared/constants/team";
import { MemberRole } from "@szumworks/shared/types/team";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createAccess, toolsFor } from "#engine/access";

let home: string;
let worktree: string;

beforeEach(() => {
  home = realpathSync(mkdtempSync(path.join(tmpdir(), "szumworks-access-")));
  worktree = path.join(home, "worktrees", "run-1");
  mkdirSync(path.join(worktree, "apps/web/src"), { recursive: true });
  mkdirSync(path.join(home, "plugin"));
  writeFileSync(path.join(home, "szumworks.db"), "");
  symlinkSync(home, path.join(worktree, "apps/web/src/out"));
});

afterEach(() => rmSync(home, { force: true, recursive: true }));

function accessOf(role: MemberRole, folders = ["apps/web"]) {
  return createAccess({
    folders,
    permissions: ROLE_PERMISSIONS[role],
    readable: [path.join(home, "plugin")],
    worktree
  });
}

test.each([
  ["a file of its module", "apps/web/src/list.ts", true],
  ["a new folder of its module", "apps/web/src/new/deep/list.ts", true],
  ["the root lock file", "package-lock.json", true],
  ["another module", "apps/server/index.ts", false],
  ["a module whose name only starts the same", "apps/web-admin/index.ts", false],
  ["a CI workflow", ".github/workflows/ci.yml", false],
  ["a secrets file", "apps/web/.env.local", false],
  ["a secrets file in capitals", "apps/web/.ENV", false],
  ["permission settings", "apps/web/.claude/settings.json", false],
  ["git's own data", ".git", false],
  ["a path that climbs out", "apps/web/../../../../szumworks.db", false],
  ["the data folder through a link", "apps/web/src/out/szumworks.db", false]
])("a developer and %s", (_name, file, allowed) => {
  const decide = accessOf(MemberRole.DEVELOPER);

  expect(decide("Write", { file_path: path.join(worktree, file) }).allowed).toBe(allowed);
  expect(decide("Edit", { file_path: file }).allowed).toBe(allowed);
});

test.each([".github/workflows/ci.yml", ".env", ".claude/settings.local.json"])(
  "%s stays protected from a member with the whole project",
  (file) => {
    expect(accessOf(MemberRole.DEVELOPER, ["."])("Write", { file_path: file }).allowed).toBe(false);
  }
);

test("a tester changes tests and nothing else", () => {
  const decide = accessOf(MemberRole.TESTER);

  expect(decide("Write", { file_path: "apps/web/src/list.test.ts" }).allowed).toBe(true);
  expect(decide("Write", { file_path: "apps/web/tests/list.py" }).allowed).toBe(true);
  expect(decide("Edit", { file_path: "apps/web/src/list.ts" }).allowed).toBe(false);
  expect(decide("Edit", { file_path: "apps/server/src/list.test.ts" }).allowed).toBe(false);
});

test("a reviewer has no tool that changes files", () => {
  expect(toolsFor(ROLE_PERMISSIONS.reviewer)).toEqual(["Read", "Glob", "Grep", "Skill", "Bash"]);
  expect(accessOf(MemberRole.REVIEWER)("Write", { file_path: "apps/web/src/list.ts" }).allowed).toBe(false);
});

test("reading stays in the checkout and the plugins", () => {
  const decide = accessOf(MemberRole.REVIEWER);

  expect(decide("Read", { file_path: path.join(worktree, "package.json") }).allowed).toBe(true);
  expect(decide("Read", { file_path: path.join(home, "plugin/skills/a/SKILL.md") }).allowed).toBe(true);
  expect(decide("Read", { file_path: path.join(home, "szumworks.db") }).allowed).toBe(false);
  expect(decide("Grep", { path: home, pattern: "token" }).allowed).toBe(false);
  expect(decide("Glob", { pattern: "../../**/*.db" }).allowed).toBe(false);
  expect(decide("Glob", { pattern: "**/*.ts" }).allowed).toBe(true);
});

test.each([
  ["git push origin HEAD", false],
  ["npm test && git -C . push", false],
  ["gh pr create --fill", false],
  ["git -c core.pager=cat --no-pager push", false],
  ["git diff HEAD", true],
  ["npm run push-data", true]
])("the command `%s`", (command, allowed) => {
  expect(accessOf(MemberRole.DEVELOPER)("Bash", { command }).allowed).toBe(allowed);
});

test("reads a long run of options without backtracking", () => {
  const command = `git ${"-! ".repeat(5000)}status`;

  expect(accessOf(MemberRole.DEVELOPER)("Bash", { command }).allowed).toBe(true);
});

test("refuses leaving the sandbox and tools it does not know", () => {
  const decide = accessOf(MemberRole.DEVELOPER);

  expect(decide("Bash", { command: "ls", dangerouslyDisableSandbox: true }).allowed).toBe(false);
  expect(decide("Agent", { prompt: "help" }).allowed).toBe(false);
  expect(decide("WebFetch", { url: "https://example.test" }).allowed).toBe(false);
});
