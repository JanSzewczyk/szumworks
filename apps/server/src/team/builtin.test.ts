import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DEFAULT_LINES } from "@szumworks/shared/constants/project";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { AgentCatalog } from "@szumworks/shared/schemas/agent-catalog";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Member, Template, TemplateInput } from "@szumworks/shared/schemas/team";
import type { BuiltinAgent } from "@szumworks/shared/types/team";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";

import { createCatalogRepository } from "#catalog/repository";
import { memberTemplates, memberVersions } from "#db/schema";
import { openStorage, type Storage } from "#system/storage";
import { createTeamRepository, type TeamRepository } from "#team/repository";

let tmp: string;
let storage: Storage;
let team: TeamRepository;

const NO_PLUGIN: AgentCatalog = { entries: [], errors: [], sources: [], unreadPlugins: [] };

const PLUGIN_AGENTS = [
  "plan-reviewer",
  "codebase-surveyor",
  "history-analyst",
  "docs-researcher",
  "risk-analyst",
  "spec-verifier"
];

const WITH_PLUGIN: AgentCatalog = {
  ...NO_PLUGIN,
  entries: PLUGIN_AGENTS.map((name) => ({
    description: "",
    file: name,
    kind: "agent",
    model: null,
    name: `sdd:${name}`,
    origin: "test",
    projectId: null,
    source: "plugin",
    tools: null
  }))
};

/** As `addCrew` saved it before there were built-in agents. */
const SURVEYOR: TemplateInput = {
  base: { kind: "none", ref: "" },
  description: "Szuka miejsc w kodzie, których dotknie funkcja, wzorców i gotowych elementów do użycia.",
  maxCostUsd: 1,
  model: "sonnet",
  name: "Badacz kodu",
  role: "researcher"
};

const SURVEYOR_BASE = { kind: "agent", ref: "sdd:codebase-surveyor" } as const;

function ok<T>([error, data]: Result<T>): T {
  if (error) throw error;
  return data;
}

function addProject(name: string): Project {
  return ok(
    createCatalogRepository(storage.database).create(
      {
        description: "",
        enabled: true,
        env: {},
        gateCommands: [],
        lines: DEFAULT_LINES,
        mainBranch: "main",
        modules: [
          {
            dependsOn: [],
            gateCommands: [],
            implementer: null,
            name: "app",
            path: "app",
            profileId: "react",
            technology: "react"
          }
        ],
        name,
        path: path.join(tmp, name),
        prepareCommand: "",
        startCommand: "",
        startUrl: ""
      },
      null
    )
  );
}

function start(catalog: AgentCatalog): void {
  ok(team.ensureBuiltins(() => catalog));
}

/** Each a second after the previous one, so that the oldest is known. */
function addTemplate(settings: TemplateInput, second = 0): Template {
  const known = new Set(ok(team.templates()).map(({ id }) => id));
  const created = ok(team.createTemplate(settings)).find(({ id }) => !known.has(id));
  if (!created) throw new Error("setup failed");
  storage.database.orm
    .update(memberTemplates)
    .set({ createdAt: new Date(2026, 0, 1, 0, 0, second) })
    .where(eq(memberTemplates.id, created.id))
    .run();
  return created;
}

function addMember(project: Project, templateId: string): Member {
  const input = { enabled: true, isDefault: false, overrides: {}, scope: { kind: "project" as const }, templateId };
  return ok(team.createMember(project, input, NO_PLUGIN));
}

function builtin(key: BuiltinAgent): Template {
  const found = ok(team.templates()).find((template) => template.builtin === key);
  if (!found) throw new Error(`No agent ${key}`);
  return found;
}

function edit({ id, settings }: Template, change: Partial<TemplateInput>): void {
  ok(team.updateTemplate(id, { ...settings, ...change }));
}

function stored() {
  const { orm } = storage.database;
  return { templates: orm.select().from(memberTemplates).all(), versions: orm.select().from(memberVersions).all() };
}

beforeEach(async () => {
  tmp = mkdtempSync(path.join(tmpdir(), "szumworks-builtin-"));
  storage = ok(await openStorage(path.join(tmp, "home")));
  team = createTeamRepository(storage.database);
});

afterEach(() => {
  storage.close();
  rmSync(tmp, { force: true, recursive: true });
});

test("an empty database gets every agent, the verifier only with the plugin", () => {
  start(NO_PLUGIN);

  const first = ok(team.templates());
  expect(first.map((template) => template.builtin).toSorted()).toEqual([
    "architect",
    "codebase-surveyor",
    "docs-researcher",
    "history-analyst",
    "hunter",
    "plan-reviewer",
    "risk-analyst",
    "triage"
  ]);
  expect(first.every((template) => template.settings.base?.kind === "none" && template.usedIn.length === 0)).toBe(true);

  start(WITH_PLUGIN);

  expect(builtin("spec-verifier").settings.base).toEqual({ kind: "agent", ref: "sdd:spec-verifier" });
  expect(ok(team.templates())).toHaveLength(9);
});

test("a second start changes nothing", () => {
  const project = addProject("shop");
  start(WITH_PLUGIN);
  ok(team.addCrew(project, WITH_PLUGIN));
  const before = stored();

  start(WITH_PLUGIN);
  start(NO_PLUGIN);

  expect(stored()).toEqual(before);
});

test("a template the user already has becomes the built-in agent with its settings, in either language", () => {
  const polish = addTemplate({ ...SURVEYOR, description: "Po mojemu", maxCostUsd: 7 });
  const english = addTemplate({ description: "Mine", name: "Architect", role: "architect" });
  const otherRole = addTemplate({ description: "Mine", name: "Issue triage", role: "developer" });

  start(WITH_PLUGIN);

  expect(builtin("codebase-surveyor")).toMatchObject({ id: polish.id, settings: polish.settings });
  expect(builtin("architect")).toMatchObject({ id: english.id, settings: english.settings });
  expect(builtin("triage").id).not.toBe(otherRole.id);
});

test("of a team made before and after the plugin, the template built on an agent gets the key", () => {
  const before = addTemplate(SURVEYOR, 1);
  const member = addMember(addProject("shop"), before.id);
  const after = addTemplate({ ...SURVEYOR, base: SURVEYOR_BASE }, 2);

  start(WITH_PLUGIN);

  expect(builtin("codebase-surveyor").id).toBe(after.id);
  expect(ok(team.templates()).find(({ id }) => id === before.id)).toEqual({
    builtin: null,
    id: before.id,
    settings: SURVEYOR,
    usedIn: [{ memberId: member.id, projectId: member.projectId, projectName: "shop" }]
  });
});

test("of templates with the same base, the one in use gets the key, then the oldest", () => {
  addTemplate(SURVEYOR, 1);
  const used = addTemplate(SURVEYOR, 2);
  addMember(addProject("shop"), used.id);
  addTemplate({ ...SURVEYOR, name: "Badacz historii" }, 4);
  const oldest = addTemplate({ ...SURVEYOR, name: "Badacz historii" }, 3);

  start(NO_PLUGIN);

  expect(builtin("codebase-surveyor").id).toBe(used.id);
  expect(builtin("history-analyst").id).toBe(oldest.id);
});

test("a plugin installed later gives its agents to those the user did not describe anew", () => {
  const project = addProject("shop");
  const english = "Looks in the history for similar changes and the reasons for the code as it is.";
  addTemplate({ description: english, name: "History analyst", role: "researcher" });
  start(NO_PLUGIN);
  ok(team.addCrew(project, NO_PLUGIN));
  edit(builtin("plan-reviewer"), { description: "Po mojemu" });
  edit(builtin("codebase-surveyor"), { name: "Zwiadowca" });

  start(WITH_PLUGIN);

  expect(builtin("plan-reviewer").settings.base?.kind).toBe("none");
  expect(builtin("codebase-surveyor").settings).toMatchObject({ base: SURVEYOR_BASE, name: "Zwiadowca" });
  expect(builtin("history-analyst").settings.base?.ref).toBe("sdd:history-analyst");
  const members = ok(team.team(project, WITH_PLUGIN));
  const surveyor = members.find((member) => member.settings.name === "Zwiadowca");
  expect(surveyor?.settings.base).toEqual(SURVEYOR_BASE);
  expect(surveyor?.versions.map(({ version }) => version)).toEqual([3, 2, 1]);
});

test("a renamed agent is still the one that is added, and only once", () => {
  const project = addProject("shop");
  start(WITH_PLUGIN);
  edit(builtin("architect"), { name: "Strateg" });
  edit(builtin("hunter"), { name: "Tropiciel" });

  const crew = ok(team.addCrew(project, WITH_PLUGIN));
  const hunter = ok(team.addHunter(project, WITH_PLUGIN));

  expect(crew[0]).toMatchObject({ settings: { name: "Strateg" }, templateId: builtin("architect").id });
  expect(crew).toHaveLength(7);
  expect(hunter).toMatchObject({ settings: { name: "Tropiciel" }, templateId: builtin("hunter").id });
  expect(team.addCrew(project, WITH_PLUGIN)[0]?.code).toBe("already-exists");
  expect(team.addHunter(project, WITH_PLUGIN)[0]?.code).toBe("already-exists");
  /** The renamed hunter is not taken for the one who does the triage. */
  expect(ok(team.addTriage(project, WITH_PLUGIN)).templateId).toBe(builtin("triage").id);
  expect(ok(team.templates())).toHaveLength(9);
});

test("the crew leaves out the verifier when its plugin is gone", () => {
  start(WITH_PLUGIN);

  const crew = ok(team.addCrew(addProject("shop"), NO_PLUGIN));

  expect(crew.map((member) => member.settings.role)).not.toContain("reviewer");
  expect(crew).toHaveLength(6);
});

test("a member on the user's own copy of an agent counts as that agent", () => {
  const project = addProject("shop");
  const copy = addTemplate(SURVEYOR, 1);
  addTemplate({ ...SURVEYOR, base: SURVEYOR_BASE }, 2);
  addMember(project, copy.id);
  start(WITH_PLUGIN);

  const crew = ok(team.addCrew(project, WITH_PLUGIN));

  expect(crew.filter((member) => member.settings.name === "Badacz kodu")).toHaveLength(1);
});

test("a built-in agent is not removed, even when no project uses it", () => {
  start(NO_PLUGIN);
  const own = addTemplate({ description: "d", name: "Mój", role: "developer" });

  const [error] = team.removeTemplate(builtin("triage").id);

  expect(error).toMatchObject({
    code: "permission-denied",
    message: "Wbudowanego wzorca nie można usunąć, można go tylko zmienić"
  });
  expect(builtin("triage").settings.name).toBe("Selekcjoner zgłoszeń");
  expect(ok(team.removeTemplate(own.id)).map(({ id }) => id)).not.toContain(own.id);
});

test("a catalog that cannot be read is an error, not a crash", () => {
  const [error] = team.ensureBuiltins(() => {
    throw new Error("broken link");
  });

  expect(error?.code).toBe("internal");
  expect(ok(team.templates())).toEqual([]);
});
