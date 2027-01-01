import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, expect, test } from "vitest";

import { readAgentCatalog } from "#catalog/agents";

let tmp: string;

function file(relative: string, content: string): void {
  const target = path.join(tmp, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

beforeEach(() => {
  tmp = mkdtempSync(path.join(tmpdir(), "szumworks-agents-"));
  file(
    "claude/plugins/known_marketplaces.json",
    JSON.stringify({
      local: { source: { path: path.join(tmp, "market"), source: "directory" } },
      remote: { source: { repo: "x/y", source: "github" } }
    })
  );
  file("market/.claude-plugin/marketplace.json", JSON.stringify({ plugins: [{ name: "team", source: "./team" }] }));
  file("market/team/agents/dev.md", "---\nname: developer\ndescription: Writes code\nmodel: sonnet\n---\nBody");
  file("market/team/skills/run/SKILL.md", "---\nname: run\ndescription: Runs a task\n---\n");
  file("claude/skills/mine/SKILL.md", "---\ndescription: My own\n---\n");
  file("repo/.claude/agents/local.md", "---\nname: local\ndescription: Project agent\n---\n");
});

afterEach(() => {
  rmSync(tmp, { force: true, recursive: true });
});

function read() {
  return readAgentCatalog({
    claudeDir: path.join(tmp, "claude"),
    projects: [{ id: "repo-id", name: "repo", path: path.join(tmp, "repo") }]
  });
}

test("reads plugin, user and project definitions, prefixing plugin names", () => {
  const { entries, errors } = read();

  expect(errors).toEqual([]);
  expect(entries.map((entry) => [entry.kind, entry.name, entry.source, entry.projectId])).toEqual([
    ["agent", "local", "project", "repo-id"],
    ["skill", "mine", "user", null],
    ["agent", "team:developer", "plugin", null],
    ["skill", "team:run", "plugin", null]
  ]);
});

test("keeps a broken definition in the list and reports it", () => {
  file("claude/agents/broken.md", "no header here");

  const { entries, errors } = read();

  expect(entries.map((entry) => entry.name)).toContain("broken");
  expect(errors).toEqual([{ file: path.join(tmp, "claude/agents/broken.md"), message: "Brak nagłówka frontmatter" }]);
});
