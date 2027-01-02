import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { MemberOverrides, MemberSettings } from "@szumworks/shared/schemas/team";
import { resolveMember } from "@szumworks/shared/utils/member";
import { expect, test } from "vitest";

import { member } from "../test/story-data";
import { usesOf } from "./agent-uses";

const AGENT: MemberSettings = resolveMember(
  DEFAULT_LIMITS,
  {
    base: { kind: "agent", ref: "web:developer" },
    name: "Dev",
    removedPermissions: ["run-commands"],
    role: "developer"
  },
  {}
).settings;

/** Only what the table reads of a project. */
function project(id: string): Project {
  return {
    id,
    modules: [
      { name: "studio", path: "apps/studio" },
      { name: "api-client", path: "packages/api" }
    ],
    name: id.toUpperCase()
  } as Project;
}

const PROJECTS = [project("shop"), project("blog")];

function inShop(overrides: MemberOverrides) {
  const shop = member("dev", "shop", { overrides, settings: { ...AGENT, ...overrides } });
  return usesOf("dev", AGENT, { members: [shop], projects: PROJECTS, runs: [] })[0];
}

test("lists the members made from the agent, in the order of the projects", () => {
  const members = [member("dev", "blog"), member("other", "shop"), member("dev", "shop"), member("dev", "gone")].map(
    (item) => ({ ...item, scope: { kind: "project" as const }, settings: AGENT })
  );

  const uses = usesOf("dev", AGENT, { members, projects: PROJECTS, runs: [] });

  expect(uses.map(({ memberId, project: { name }, scope }) => [memberId, name, scope])).toEqual([
    ["dev@shop", "SHOP", "Cały projekt"],
    ["dev@blog", "BLOG", "Cały projekt"]
  ]);
});

test("names the modules, and shows the path of one that is gone", () => {
  const shop = member("dev", "shop", {
    scope: { kind: "modules", paths: ["packages/api", "apps/old"] },
    settings: AGENT
  });

  const [use] = usesOf("dev", AGENT, { members: [shop], projects: PROJECTS, runs: [] });

  expect(use?.scope).toBe("api-client, apps/old");
});

test.each<[string, MemberOverrides, Array<string>]>([
  ["nothing", {}, []],
  ["the value the agent has", { maxTurns: AGENT.maxTurns, model: AGENT.model }, []],
  ["another name", { name: "Ala" }, ["Nazwa: Ala"]],
  ["another base", { base: { kind: "agent", ref: "web:other" } }, ["Podstawa: web:other"]],
  ["no base", { base: { kind: "none", ref: "" }, description: "Pisze" }, ["Podstawa: Własny opis", "Inny opis"]],
  ["another model and turns", { maxTurns: 30, model: "opus" }, ["Model: opus", "Limit tur: 30"]],
  ["another time", { timeoutMinutes: 45 }, ["Limit czasu: 45 min"]],
  ["fewer permissions", { removedPermissions: ["run-commands", "edit-tests"] }, ["Inne uprawnienia"]],
  ["more permissions", { removedPermissions: [] }, ["Inne uprawnienia"]],
  ["another role", { removedPermissions: [], role: "tester" }, ["Rola: Tester"]]
])("a project that sets %s", (_, overrides, differences) => {
  expect(inShop(overrides)?.differences).toEqual(differences);
});

test("another cost is a sum of money", () => {
  expect(inShop({ maxCostUsd: 8 })?.differences).toEqual([expect.stringMatching(/^Limit kosztu: 8,00\sUSD$/)]);
});

test("a missing base goes before the work, and a member that is off is marked", () => {
  const run = { crew: ["dev@shop"], status: "running", workingIds: ["dev@shop"] } as RunSummary;
  function markOf(values: Parameters<typeof member>[2], runs: Array<RunSummary>) {
    const shop = member("dev", "shop", { scope: { kind: "project" }, settings: AGENT, ...values });
    return usesOf("dev", AGENT, { members: [shop], projects: PROJECTS, runs })[0]?.mark?.kind ?? null;
  }

  expect([
    markOf({}, []),
    markOf({}, [run]),
    markOf({ baseMissing: true }, [run]),
    markOf({ enabled: false }, [])
  ]).toEqual([null, "working", "missing", "off"]);
});
