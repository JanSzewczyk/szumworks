import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { AgentCatalog, CatalogEntry } from "@szumworks/shared/schemas/agent-catalog";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Member } from "@szumworks/shared/schemas/team";
import { afterEach, beforeEach, expect, test } from "vitest";

import { checkNames } from "#catalog/name-check";

let tmp: string;

function entry(name: string, description = ""): CatalogEntry {
  return {
    description,
    file: name,
    kind: "agent",
    model: null,
    name,
    origin: "mkt",
    projectId: null,
    source: "plugin",
    tools: null
  };
}

const CATALOG: AgentCatalog = {
  entries: [
    entry("frontend-team:frontend-reviewer", "Reviews React or Next.js apps"),
    entry("python-team:python-reviewer", "Reviews Python"),
    entry("qa-team:qa-engineer")
  ],
  errors: [],
  sources: [{ folder: "/mkt", origin: "mkt", plugins: ["frontend-team"], source: "plugin" }],
  unreadPlugins: ["impeccable"]
};

function file(relative: string, content: string): void {
  const target = path.join(tmp, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

beforeEach(() => {
  tmp = mkdtempSync(path.join(tmpdir(), "szumworks-names-"));
});

afterEach(() => {
  rmSync(tmp, { force: true, recursive: true });
});

function check() {
  return checkNames({ id: "p", name: "repo", path: tmp } as Project, [], CATALOG);
}

test("flags old names in capabilities.yml and suggests the new ones", () => {
  file(
    "specs/capabilities.yml",
    [
      "review:",
      "  projects:",
      "    api: agent:python:python-reviewer",
      "    studio: agent:nextjs:code-reviewer",
      "  checks: [agent:testing:qa-engineer, agent:qa-team:qa-engineer]",
      "  other: [agent:general-purpose, agent:impeccable:documenter, command:npm test]"
    ].join("\n")
  );

  expect(check().map((finding) => [finding.place, finding.name, finding.suggestions[0]])).toEqual([
    ["specs/capabilities.yml: review.projects.api", "python:python-reviewer", "python-team:python-reviewer"],
    ["specs/capabilities.yml: review.projects.studio", "nextjs:code-reviewer", "frontend-team:frontend-reviewer"],
    ["specs/capabilities.yml: review.checks", "testing:qa-engineer", "qa-team:qa-engineer"]
  ]);
});

test("flags an enabled plugin its marketplace no longer lists", () => {
  file(".claude/settings.json", JSON.stringify({ enabledPlugins: { "performance@mkt": true, "x@elsewhere": true } }));

  expect(check().map((finding) => finding.name)).toEqual(["performance@mkt"]);
});

test("flags a member whose base is gone", () => {
  const member = {
    baseMissing: true,
    settings: { base: { kind: "agent", ref: "testing:qa-engineer" }, name: "Zgubiony" }
  } as Member;

  expect(checkNames({ id: "p", name: "repo", path: tmp } as Project, [member], CATALOG)).toMatchObject([
    { place: "Zespół: Zgubiony", suggestions: ["qa-team:qa-engineer"] }
  ]);
});
