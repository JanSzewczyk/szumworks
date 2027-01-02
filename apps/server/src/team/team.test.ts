import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { ModuleAgents, ModuleInput, Project, ProjectInput } from "@szumworks/shared/schemas/project";
import type { Member, MemberInput } from "@szumworks/shared/schemas/team";
import { afterEach, beforeEach, expect, test } from "vitest";

import { type CatalogRepository, createCatalogRepository } from "#catalog/repository";
import { openStorage, type Storage } from "#system/storage";
import { createTeamRepository, type TeamRepository } from "#team/repository";

let tmp: string;
let storage: Storage;
let projects: CatalogRepository;
let team: TeamRepository;

const CATALOG: AgentCatalog = {
  entries: ["frontend-team:frontend-developer", "frontend-team:frontend-tester", "qa-team:qa-engineer"].map((name) => ({
    description: "",
    file: name,
    kind: "agent",
    model: null,
    name,
    origin: "test",
    projectId: null,
    source: "plugin",
    tools: null
  })),
  errors: [],
  sources: [],
  unreadPlugins: []
};

const AGENTS: ModuleAgents = {
  developer: "frontend-team:frontend-developer",
  qa: "qa-team:qa-engineer",
  tester: "frontend-team:frontend-tester"
};

function moduleAt(modulePath: string, technology: string, agents: ModuleAgents = AGENTS): ModuleInput {
  return {
    agents,
    dependsOn: [],
    gateCommands: [],
    name: modulePath,
    path: modulePath,
    technology
  };
}

function addProject(name: string, modules: ProjectInput["modules"]): Project {
  const [error, project] = projects.create(
    {
      description: "",
      enabled: true,
      env: {},
      gateCommands: [],
      lines: DEFAULT_LINES,
      mainBranch: "main",
      modules,
      name,
      path: path.join(tmp, name),
      prepareCommand: "",
      startCommand: "",
      startUrl: ""
    },
    null
  );
  if (error) throw error;
  return project;
}

function ok<T>([error, data]: Result<T>): T {
  if (error) throw error;
  return data;
}

function asInput({ templateId, overrides, scope, enabled, isDefault }: Member): MemberInput {
  return { enabled, isDefault, overrides, scope, templateId };
}

function find(members: Array<Member>, name: string): Member {
  const member = members.find((item) => item.settings.name === name);
  if (!member) throw new Error(`No member ${name}`);
  return member;
}

beforeEach(async () => {
  tmp = mkdtempSync(path.join(tmpdir(), "szumworks-team-"));
  const [error, opened] = await openStorage(path.join(tmp, "home"));
  if (error) throw error;
  storage = opened;
  projects = createCatalogRepository(storage.database);
  team = createTeamRepository(storage.database);
});

afterEach(() => {
  storage.close();
  rmSync(tmp, { force: true, recursive: true });
});

test("proposes one member per role and agent and shares templates between projects", () => {
  const plain = addProject("plain", [moduleAt(".", "Next.js")]);
  const mono = addProject("mono", [moduleAt("apps/studio", "Next.js"), moduleAt("packages/client", "TypeScript")]);

  const first = ok(team.propose(plain, CATALOG));
  const second = ok(team.propose(mono, CATALOG));

  expect(second.map((member) => [member.settings.name, member.settings.base.ref, member.scope.kind])).toEqual([
    ["Programista Next.js", AGENTS.developer, "project"],
    ["Tester Next.js", AGENTS.tester, "project"],
    ["QA Next.js", AGENTS.qa, "project"]
  ]);
  expect(find(second, "Programista Next.js").templateId).toBe(find(first, "Programista Next.js").templateId);
  expect(find(second, "Programista Next.js").isDefault).toBe(true);

  const developer = find(first, "Programista Next.js");
  const shared = ok(team.templates()).find((template) => template.id === developer.templateId);
  expect(shared?.usedIn.toSorted((a, b) => a.projectName.localeCompare(b.projectName))).toEqual([
    { memberId: find(second, "Programista Next.js").id, projectId: mono.id, projectName: "mono" },
    { memberId: developer.id, projectId: plain.id, projectName: "plain" }
  ]);
});

test("names a member after the technologies of its modules", () => {
  const project = addProject("mono", [
    moduleAt("apps/web", "React, Vite"),
    moduleAt("apps/admin", "React, Next.js"),
    moduleAt("apps/api", "Node.js, Hono", { developer: AGENTS.developer }),
    moduleAt("tools", "", { tester: AGENTS.qa })
  ]);

  const members = ok(team.propose(project, CATALOG));

  expect(members.map((member) => member.settings.name)).toEqual([
    "Programista React, Node.js",
    "Tester React",
    "Tester",
    "QA React"
  ]);
  expect(members[0]?.scope).toEqual({ kind: "modules", paths: ["apps/web", "apps/admin", "apps/api"] });
});

test("proposes nobody where the scan chose no agents, or only ones that are gone", () => {
  const before = addProject("before", [moduleAt(".", "React", {})]);
  const renamed = addProject("renamed", [moduleAt(".", "React", { developer: "old:developer" })]);

  expect(ok(team.propose(before, CATALOG))).toEqual([]);
  expect(ok(team.propose(renamed, CATALOG))).toEqual([]);
});

test("never replaces a team the project already has", () => {
  const project = addProject("one", [moduleAt(".", "Next.js")]);
  ok(team.propose(project, CATALOG));

  const [error] = team.propose(project, CATALOG);

  expect(error?.code).toBe("already-exists");
});

test("a template change reaches members, keeps their overrides and adds versions", () => {
  const first = addProject("first", [moduleAt(".", "Next.js")]);
  const second = addProject("second", [moduleAt(".", "Next.js")]);
  ok(team.propose(first, CATALOG));
  const member = find(ok(team.propose(second, CATALOG)), "Programista Next.js");
  ok(team.updateMember(member.id, second, { ...asInput(member), overrides: { model: "opus" } }, CATALOG));
  const template = ok(team.templates()).find((item) => item.settings.name === "Programista Next.js");
  if (!template) throw new Error("setup failed");

  ok(team.updateTemplate(template.id, { ...template.settings, maxTurns: 10, model: "haiku" }));

  const inFirst = find(ok(team.team(first, CATALOG)), "Programista Next.js");
  const inSecond = find(ok(team.team(second, CATALOG)), "Programista Next.js");
  expect(inFirst.settings).toMatchObject({ maxTurns: 10, model: "haiku" });
  expect(inFirst.origins.maxTurns).toBe("template");
  expect(inFirst.versions.map((item) => item.version)).toEqual([2, 1]);
  expect(inSecond.settings).toMatchObject({ maxTurns: 10, model: "opus" });
  expect(inSecond.origins.model).toBe("member");
  expect(inSecond.versions.map((item) => item.version)).toEqual([3, 2, 1]);
});

test("saving without a change adds no version", () => {
  const project = addProject("one", [moduleAt(".", "Next.js")]);
  const [member] = ok(team.propose(project, CATALOG));
  if (!member) throw new Error("setup failed");

  ok(team.updateMember(member.id, project, { ...asInput(member), enabled: false }, CATALOG));
  ok(team.saveLimits(DEFAULT_LIMITS));

  expect(find(ok(team.team(project, CATALOG)), member.settings.name).versions).toHaveLength(1);
});

test("creates a member from a description alone, and refuses one with neither", () => {
  const project = addProject("one", [moduleAt(".", "", {})]);
  const input: MemberInput = {
    enabled: true,
    isDefault: true,
    overrides: { description: "Szuka usprawnień", name: "Łowca ulepszeń", role: "specialist" },
    scope: { kind: "project" },
    templateId: null
  };

  const created = ok(team.createMember(project, input, CATALOG));
  const [error] = team.createMember(project, { ...input, overrides: { name: "Pusty", role: "developer" } }, CATALOG);

  expect(created).toMatchObject({ baseMissing: false, isDefault: false });
  expect(error?.message).toBe("Członek bez podstawy potrzebuje opisu");
});

test("refuses permissions a role does not give", () => {
  const project = addProject("one", [moduleAt(".", "", {})]);

  const [error] = team.createMember(
    project,
    {
      enabled: true,
      isDefault: false,
      overrides: { description: "d", name: "R", removedPermissions: ["edit-code"], role: "reviewer" },
      scope: { kind: "project" },
      templateId: null
    },
    CATALOG
  );

  expect(error?.message).toBe("Można odebrać tylko uprawnienia, które daje rola");
});

test("keeps members and their scope through a project save, and flags a removed module", () => {
  const project = addProject("mono", [moduleAt("apps/a", "Next.js"), moduleAt("apps/b", "", {})]);
  ok(team.propose(project, CATALOG));

  const [error, saved] = projects.update(project.id, { ...project, modules: [moduleAt("apps/b", "", {})] }, null);
  if (error) throw error;

  const developer = find(ok(team.team(saved, CATALOG)), "Programista Next.js");
  expect(developer.scope).toEqual({ kind: "modules", paths: ["apps/a"] });
  expect(developer.missingModules).toEqual(["apps/a"]);
});

test("keeps one default developer per module", () => {
  const project = addProject("one", [moduleAt(".", "Next.js")]);
  const proposed = find(ok(team.propose(project, CATALOG)), "Programista Next.js");

  ok(team.createMember(project, { ...asInput(proposed), isDefault: true, overrides: { name: "Drugi" } }, CATALOG));

  const members = ok(team.team(project, CATALOG));
  expect(find(members, "Drugi").isDefault).toBe(true);
  expect(find(members, "Programista Next.js").isDefault).toBe(false);
});

test("keeps a template that is in use", () => {
  const project = addProject("one", [moduleAt(".", "Next.js")]);
  const [member] = ok(team.propose(project, CATALOG));

  const [error] = team.removeTemplate(member?.templateId ?? "");

  expect(error?.code).toBe("already-exists");
});

test("sees only the project's own local definitions", () => {
  const owner = addProject("owner", [moduleAt(".", "", {})]);
  const other = addProject("other", [moduleAt(".", "", {})]);
  const local = { ...CATALOG.entries[0], name: "local-helper", projectId: owner.id, source: "project" };
  const catalog: AgentCatalog = { ...CATALOG, entries: [local as AgentCatalog["entries"][number]] };
  const input: MemberInput = {
    enabled: true,
    isDefault: false,
    overrides: { base: { kind: "agent", ref: "local-helper" }, name: "Pomocnik", role: "developer" },
    scope: { kind: "project" },
    templateId: null
  };

  expect(ok(team.createMember(owner, input, catalog)).baseMissing).toBe(false);
  expect(ok(team.createMember(other, input, catalog)).baseMissing).toBe(true);
});

test("drops the default mark when a template stops being a developer", () => {
  const project = addProject("one", [moduleAt(".", "Next.js")]);
  const developer = find(ok(team.propose(project, CATALOG)), "Programista Next.js");
  const template = ok(team.templates()).find((item) => item.id === developer.templateId);
  if (!template) throw new Error("setup failed");

  ok(team.updateTemplate(template.id, { ...template.settings, role: "reviewer" }));

  expect(find(ok(team.team(project, CATALOG)), "Programista Next.js").isDefault).toBe(false);
});

test("the feature crew is added once, from the plugin's agents or from a description without them", () => {
  const project = addProject("shop", [moduleAt("app", "React")]);
  const names = [
    "plan-reviewer",
    "codebase-surveyor",
    "history-analyst",
    "docs-researcher",
    "risk-analyst",
    "spec-verifier"
  ];
  const [known] = CATALOG.entries;
  if (!known) throw new Error("No entry");
  const withPlugin = { ...CATALOG, entries: names.map((name) => ({ ...known, file: name, name: `sdd:${name}` })) };

  const [, plain] = team.addCrew(project, CATALOG);
  expect(plain?.map((member) => [member.settings.role, member.settings.base.kind])).toEqual([
    ["architect", "none"],
    ["architect", "none"],
    ["researcher", "none"],
    ["researcher", "none"],
    ["researcher", "none"],
    ["researcher", "none"]
  ]);
  const [, other] = team.addCrew(addProject("blog", [moduleAt("app", "React")]), withPlugin);
  expect(other?.map((member) => member.settings.base.ref)).toEqual(["", ...names.map((name) => `sdd:${name}`)]);
  expect(other?.[0]?.settings).toMatchObject({ model: "opus", name: "Architekt" });

  const [error] = team.addCrew(project, CATALOG);
  expect(error?.message).toContain("ma już wszystkich");
});
