import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { Project, ProjectInput } from "@szumworks/shared/schemas/project";
import type { Member, MemberInput } from "@szumworks/shared/schemas/team";
import { afterEach, beforeEach, expect, test } from "vitest";

import { defaultProfiles } from "#catalog/profiles";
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

function moduleAt(modulePath: string, profileId: string): ProjectInput["modules"][number] {
  return {
    dependsOn: [],
    gateCommands: [],
    implementer: null,
    name: modulePath,
    path: modulePath,
    profileId,
    technology: profileId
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

test("proposes one member per base and shares templates between projects", () => {
  const plain = addProject("plain", [moduleAt(".", "nextjs")]);
  const mono = addProject("mono", [moduleAt("apps/studio", "nextjs"), moduleAt("packages/client", "typescript")]);

  const first = ok(team.propose(plain, defaultProfiles(), CATALOG));
  const second = ok(team.propose(mono, defaultProfiles(), CATALOG));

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

  const developer = find(first, "Programista Next.js");
  const shared = ok(team.templates()).find((template) => template.id === developer.templateId);
  expect(shared?.usedIn.toSorted((a, b) => a.projectName.localeCompare(b.projectName))).toEqual([
    { memberId: find(second, "Programista Next.js").id, projectId: mono.id, projectName: "mono" },
    { memberId: developer.id, projectId: plain.id, projectName: "plain" }
  ]);
});

test("never replaces a team the project already has", () => {
  const project = addProject("one", [moduleAt(".", "nextjs")]);
  ok(team.propose(project, defaultProfiles(), CATALOG));

  const [error] = team.propose(project, defaultProfiles(), CATALOG);

  expect(error?.code).toBe("already-exists");
});

test("a template change reaches members, keeps their overrides and adds versions", () => {
  const first = addProject("first", [moduleAt(".", "nextjs")]);
  const second = addProject("second", [moduleAt(".", "nextjs")]);
  ok(team.propose(first, defaultProfiles(), CATALOG));
  const member = find(ok(team.propose(second, defaultProfiles(), CATALOG)), "Programista Next.js");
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
  const project = addProject("one", [moduleAt(".", "nextjs")]);
  const [member] = ok(team.propose(project, defaultProfiles(), CATALOG));
  if (!member) throw new Error("setup failed");

  ok(team.updateMember(member.id, project, { ...asInput(member), enabled: false }, CATALOG));
  ok(team.saveLimits(DEFAULT_LIMITS));

  expect(find(ok(team.team(project, CATALOG)), member.settings.name).versions).toHaveLength(1);
});

test("creates a member from a description alone, and refuses one with neither", () => {
  const project = addProject("one", [moduleAt(".", "other")]);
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
  const project = addProject("one", [moduleAt(".", "other")]);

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
  const project = addProject("mono", [moduleAt("apps/a", "nextjs"), moduleAt("apps/b", "other")]);
  ok(team.propose(project, defaultProfiles(), CATALOG));

  const [error, saved] = projects.update(project.id, { ...project, modules: [moduleAt("apps/b", "other")] }, null);
  if (error) throw error;

  const developer = find(ok(team.team(saved, CATALOG)), "Programista Next.js");
  expect(developer.scope).toEqual({ kind: "modules", paths: ["apps/a"] });
  expect(developer.missingModules).toEqual(["apps/a"]);
});

test("keeps one default developer per module", () => {
  const project = addProject("one", [moduleAt(".", "nextjs")]);
  const proposed = find(ok(team.propose(project, defaultProfiles(), CATALOG)), "Programista Next.js");

  ok(team.createMember(project, { ...asInput(proposed), isDefault: true, overrides: { name: "Drugi" } }, CATALOG));

  const members = ok(team.team(project, CATALOG));
  expect(find(members, "Drugi").isDefault).toBe(true);
  expect(find(members, "Programista Next.js").isDefault).toBe(false);
});

test("keeps a template that is in use", () => {
  const project = addProject("one", [moduleAt(".", "nextjs")]);
  const [member] = ok(team.propose(project, defaultProfiles(), CATALOG));

  const [error] = team.removeTemplate(member?.templateId ?? "");

  expect(error?.code).toBe("already-exists");
});

test("sees only the project's own local definitions", () => {
  const owner = addProject("owner", [moduleAt(".", "other")]);
  const other = addProject("other", [moduleAt(".", "other")]);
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
  const project = addProject("one", [moduleAt(".", "nextjs")]);
  const developer = find(ok(team.propose(project, defaultProfiles(), CATALOG)), "Programista Next.js");
  const template = ok(team.templates()).find((item) => item.id === developer.templateId);
  if (!template) throw new Error("setup failed");

  ok(team.updateTemplate(template.id, { ...template.settings, role: "reviewer" }));

  expect(find(ok(team.team(project, CATALOG)), "Programista Next.js").isDefault).toBe(false);
});

test("the feature crew is added once, from the plugin's agents or from a description without them", () => {
  const project = addProject("shop", [moduleAt("app", "react")]);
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
  const [, other] = team.addCrew(addProject("blog", [moduleAt("app", "react")]), withPlugin);
  expect(other?.map((member) => member.settings.base.ref)).toEqual(["", ...names.map((name) => `sdd:${name}`)]);
  expect(other?.[0]?.settings).toMatchObject({ model: "opus", name: "Architekt" });

  const [error] = team.addCrew(project, CATALOG);
  expect(error?.message).toContain("ma już wszystkich");
});
