import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { resolvePlugins } from "#catalog/plugins";

let root: string;

function put(file: string, content: unknown): void {
  const target = path.join(root, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, typeof content === "string" ? content : JSON.stringify(content));
}

function addPlugin(name: string, dependencies: Array<string>): void {
  put(`market/plugins/${name}/.claude-plugin/plugin.json`, { dependencies, name, version: "1.0.0" });
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "szumworks-plugins-"));
  put("claude/plugins/known_marketplaces.json", { mine: { source: { path: path.join(root, "market") } } });
  put("market/.claude-plugin/marketplace.json", {
    plugins: ["team", "rules", "testing"].map((name) => ({ name, source: `./plugins/${name}` }))
  });
  addPlugin("team", ["rules", "testing@mine"]);
  addPlugin("rules", ["team"]);
  addPlugin("testing", []);
});

afterEach(() => rmSync(root, { force: true, recursive: true }));

test("a plugin comes with everything it depends on, also in a circle", () => {
  const { missing, plugins } = resolvePlugins(path.join(root, "claude"), ["team"]);

  expect(missing).toEqual([]);
  expect(plugins.map((plugin) => plugin.name)).toEqual(["rules", "team", "testing"]);
});

test("a dependency that is not on this machine is named", () => {
  addPlugin("testing", ["playwright"]);

  expect(resolvePlugins(path.join(root, "claude"), ["team", "gone"]).missing).toEqual(["gone", "playwright"]);
});

test("an edited skill changes the digest even when the version stays", () => {
  put("market/plugins/team/skills/a/SKILL.md", "one");
  function digest(): string | undefined {
    const { plugins } = resolvePlugins(path.join(root, "claude"), ["team"]);
    return plugins.find((plugin) => plugin.name === "team")?.digest;
  }
  const before = digest();
  put("market/plugins/team/skills/a/SKILL.md", "two");

  expect(digest()).not.toBe(before);
});
