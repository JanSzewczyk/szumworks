import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  type AgentCatalog,
  DEFAULT_LIMITS,
  DEFAULT_LINES,
  type Member,
  type MemberInput,
  type Project,
  type ProjectInput,
  type Result
} from "@szumworks/shared";
import { afterEach, beforeEach, expect, test } from "vitest";

import { DEFAULT_PROFILES } from "../catalog/profiles.ts";
import { type CatalogRepository, createCatalogRepository } from "../catalog/repository.ts";
import { openStorage, type Storage } from "../system/storage.ts";
import { createTeamRepository, type TeamRepository } from "./repository.ts";

let tmp: string;
let storage: Storage;
let projects: CatalogRepository;
let team: TeamRepository;

const CATALOG: AgentCatalog = {
  errors: [],
  sources: [],
  unreadPlugins: [],
  entries: ["frontend-team:frontend-developer", "frontend-team:frontend-tester", "qa-team:qa-engineer"].map((name) => ({
    kind: "agent",
    name,
    description: "",
    tools: null,
    model: null,
    source: "plugin",
    origin: "test",
    projectId: null,
    file: name
  }))
};

function moduleAt(modulePath: string, profileId: string): ProjectInput["modules"][number] {
  return {
    path: modulePath,
    name: modulePath,
    technology: profileId,
    profileId,
    gateCommands: [],
    dependsOn: [],
    implementer: null
  };
}

function addProject(name: string, modules: ProjectInput["modules"]): Project {
  const [error, project] = projects.create(
    {
      name,
      path: path.join(tmp, name),
      mainBranch: "main",
      prepareCommand: "",
      gateCommands: [],
      env: {},
      lines: DEFAULT_LINES,
      enabled: true,
      modules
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
  return { templateId, overrides, scope, enabled, isDefault };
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
  rmSync(tmp, { recursive: true, force: true });
});

test("proposes one member per base and shares templates between projects", () => {
  const plain = addProject("plain", [moduleAt(".", "nextjs")]);
  const mono = addProject("mono", [moduleAt("apps/studio", "nextjs"), moduleAt("packages/client", "typescript")]);

  const first = ok(team.propose(plain, DEFAULT_PROFILES, CATALOG));
  const second = ok(team.propose(mono, DEFAULT_PROFILES, CATALOG));

  expect(second.map((member) => member.settings.name)).toEqual([
    "Programista Next.js",
    "Tester Next.js",
    "Recenzent Next.js",
    "QA"
  ]);
  expect(find(second, "Programista Next.js").templateId).toBe(find(first, "Programista Next.js").templateId);
  expect(find(second, "Programista Next.js").isDefault).toBe(true);
  /** The catalog of this test has no reviewer, as after a rename. */
  expect(find(second, "Recenzent Next.js").baseMissing).toBe(true);
  expect(find(second, "QA").baseMissing).toBe(false);
  expect(ok(team.templates()).map((template) => template.usedIn.toSorted())).toContainEqual(["mono", "plain"]);
});

test("never replaces a team the project already has", () => {
  const project = addProject("one", [moduleAt(".", "nextjs")]);
  ok(team.propose(project, DEFAULT_PROFILES, CATALOG));

  const [error] = team.propose(project, DEFAULT_PROFILES, CATALOG);

  expect(error?.code).toBe("already-exists");
});

test("a template change reaches members, keeps their overrides and adds versions", () => {
  const first = addProject("first", [moduleAt(".", "nextjs")]);
  const second = addProject("second", [moduleAt(".", "nextjs")]);
  ok(team.propose(first, DEFAULT_PROFILES, CATALOG));
  const member = find(ok(team.propose(second, DEFAULT_PROFILES, CATALOG)), "Programista Next.js");
  ok(team.updateMember(member.id, second, { ...asInput(member), overrides: { model: "opus" } }, CATALOG));
  const template = ok(team.templates()).find((item) => item.settings.name === "Programista Next.js");
  if (!template) throw new Error("setup failed");

  ok(team.updateTemplate(template.id, { ...template.settings, model: "haiku", maxTurns: 10 }));

  const inFirst = find(ok(team.team(first, CATALOG)), "Programista Next.js");
  const inSecond = find(ok(team.team(second, CATALOG)), "Programista Next.js");
  expect(inFirst.settings).toMatchObject({ model: "haiku", maxTurns: 10 });
  expect(inFirst.origins.maxTurns).toBe("template");
  expect(inFirst.versions.map((item) => item.version)).toEqual([2, 1]);
  expect(inSecond.settings).toMatchObject({ model: "opus", maxTurns: 10 });
  expect(inSecond.origins.model).toBe("member");
  expect(inSecond.versions.map((item) => item.version)).toEqual([3, 2, 1]);
});

test("saving without a change adds no version", () => {
  const project = addProject("one", [moduleAt(".", "nextjs")]);
  const [member] = ok(team.propose(project, DEFAULT_PROFILES, CATALOG));
  if (!member) throw new Error("setup failed");

  ok(team.updateMember(member.id, project, { ...asInput(member), enabled: false }, CATALOG));
  ok(team.saveLimits(DEFAULT_LIMITS));

  expect(find(ok(team.team(project, CATALOG)), member.settings.name).versions).toHaveLength(1);
});

test("creates a member from a description alone, and refuses one with neither", () => {
  const project = addProject("one", [moduleAt(".", "other")]);
  const input: MemberInput = {
    templateId: null,
    overrides: { name: "Łowca ulepszeń", role: "specialist", description: "Szuka usprawnień" },
    scope: { kind: "project" },
    enabled: true,
    isDefault: true
  };

  const created = ok(team.createMember(project, input, CATALOG));
  const [error] = team.createMember(project, { ...input, overrides: { name: "Pusty", role: "developer" } }, CATALOG);

  expect(created).toMatchObject({ baseMissing: false, isDefault: false });
  expect(error?.message).toBe("Członek bez podstawy potrzebuje opisu");
});

test("refuses permissions a role does not give", () => {
  const project = addProject("one", [moduleAt(".", "other")]);

  const [error] = team.createMember(
    project,
    {
      templateId: null,
      overrides: { name: "R", role: "reviewer", description: "d", removedPermissions: ["edit-code"] },
      scope: { kind: "project" },
      enabled: true,
      isDefault: false
    },
    CATALOG
  );

  expect(error?.message).toBe("Można odebrać tylko uprawnienia, które daje rola");
});

test("keeps members and their scope through a project save, and flags a removed module", () => {
  const project = addProject("mono", [moduleAt("apps/a", "nextjs"), moduleAt("apps/b", "other")]);
  ok(team.propose(project, DEFAULT_PROFILES, CATALOG));

  const [error, saved] = projects.update(project.id, { ...project, modules: [moduleAt("apps/b", "other")] }, null);
  if (error) throw error;

  const developer = find(ok(team.team(saved, CATALOG)), "Programista Next.js");
  expect(developer.scope).toEqual({ kind: "modules", paths: ["apps/a"] });
  expect(developer.missingModules).toEqual(["apps/a"]);
});

test("keeps one default developer per module", () => {
  const project = addProject("one", [moduleAt(".", "nextjs")]);
  const proposed = find(ok(team.propose(project, DEFAULT_PROFILES, CATALOG)), "Programista Next.js");

  ok(team.createMember(project, { ...asInput(proposed), overrides: { name: "Drugi" }, isDefault: true }, CATALOG));

  const members = ok(team.team(project, CATALOG));
  expect(find(members, "Drugi").isDefault).toBe(true);
  expect(find(members, "Programista Next.js").isDefault).toBe(false);
});

test("keeps a template that is in use", () => {
  const project = addProject("one", [moduleAt(".", "nextjs")]);
  const [member] = ok(team.propose(project, DEFAULT_PROFILES, CATALOG));

  const [error] = team.removeTemplate(member?.templateId ?? "");

  expect(error?.code).toBe("already-exists");
});

test("sees only the project's own local definitions", () => {
  const owner = addProject("owner", [moduleAt(".", "other")]);
  const other = addProject("other", [moduleAt(".", "other")]);
  const local = { ...CATALOG.entries[0], name: "local-helper", source: "project", projectId: owner.id };
  const catalog: AgentCatalog = { ...CATALOG, entries: [local as AgentCatalog["entries"][number]] };
  const input: MemberInput = {
    templateId: null,
    overrides: { name: "Pomocnik", role: "developer", base: { kind: "agent", ref: "local-helper" } },
    scope: { kind: "project" },
    enabled: true,
    isDefault: false
  };

  expect(ok(team.createMember(owner, input, catalog)).baseMissing).toBe(false);
  expect(ok(team.createMember(other, input, catalog)).baseMissing).toBe(true);
});

test("drops the default mark when a template stops being a developer", () => {
  const project = addProject("one", [moduleAt(".", "nextjs")]);
  const developer = find(ok(team.propose(project, DEFAULT_PROFILES, CATALOG)), "Programista Next.js");
  const template = ok(team.templates()).find((item) => item.id === developer.templateId);
  if (!template) throw new Error("setup failed");

  ok(team.updateTemplate(template.id, { ...template.settings, role: "reviewer" }));

  expect(find(ok(team.team(project, CATALOG)), "Programista Next.js").isDefault).toBe(false);
});
