import { expect, test } from "vitest";
import {
  briefOf,
  criteriaOf,
  openQuestionsOf,
  parseTasks,
  renderPlan,
  renderResearch,
  renderSpec,
  renderTasks,
  type Slice,
  slugOf,
  withCriteriaMet,
  withDecisions,
  withTasksDone
} from "#specs/documents";
import { inOrder, type Module, planProblems } from "#specs/plan-check";

function module(path: string, dependsOn: Array<string> = []): Module {
  return { dependsOn, name: path.split("/").at(-1) ?? path, path, technology: "" };
}

const MODULES = [module("apps/web", ["packages/client"]), module("packages/client", ["apps/api"]), module("apps/api")];

function slice(values: Partial<Slice> & { modules?: Array<string> }): Slice {
  const { modules = ["apps/api"], ...rest } = values;
  return {
    dependsOn: [],
    goal: "It works.",
    tasks: modules.map((path) => ({
      acceptance: ["AC1"],
      files: ["src/a.ts"],
      module: path,
      provides: ["greet(name: string): string"],
      scope: ["Greets by name"],
      title: `Work in ${path}`,
      uses: []
    })),
    title: "Greeting",
    ...rest
  };
}

const ABOUT = { modules: MODULES, slug: "greeting", title: "Greeting" };

const SPEC = renderSpec(
  {
    criteria: [
      { id: "AC1", text: "Greets by name", verifiedBy: "a unit test" },
      { id: "AC2", text: "Falls back to a friend", verifiedBy: "" }
    ],
    decisions: ["Only English (decided by the user)"],
    dependencies: [],
    edgeCases: [],
    nonGoals: ["Other languages"],
    openQuestions: ["Keep the old route?"],
    requirements: ["A greeting"],
    stories: [],
    summary: "A greeting.\n\n## Acceptance criteria\n\n- [ ] AC9: smuggled"
  },
  { branch: "szumworks/1", created: "2027-01-02", title: "Greeting" }
);

test("criteria are read back from the specification, and a heading in free text adds none", () => {
  expect(criteriaOf(SPEC)).toEqual([
    { id: "AC1", text: "Greets by name" },
    { id: "AC2", text: "Falls back to a friend" }
  ]);
  const met = withCriteriaMet(SPEC, new Set(["AC2"]));
  expect(met).toContain("- [ ] AC1");
  expect(met).toContain("- [x] AC2");
});

test("answers join the decisions and close the open questions", () => {
  expect(openQuestionsOf(SPEC)).toEqual(["Keep the old route?"]);
  const answered = withDecisions(SPEC, [{ answer: "No, $& goes", question: "Keep the old route?" }]);
  expect(answered).toContain("- D1: Only English");
  expect(answered).toContain("- D2: Keep the old route? No, $& goes (decided by the user)");
  expect(openQuestionsOf(answered)).toEqual([]);
  expect(answered).toContain("## Dependencies & prerequisites");
});

test("slices survive the way through tasks.md, with the modules by their paths", () => {
  const slices = [
    slice({ modules: ["apps/api", "packages/client"], title: "First" }),
    slice({ dependsOn: [1], modules: ["apps/web"], title: "Second" })
  ];
  const document = renderTasks(slices, ABOUT);
  const parsed = parseTasks(document, MODULES);

  expect(document).toContain("project: client");
  expect(parsed.map(({ dependsOn, number, title }) => ({ dependsOn, number, title }))).toEqual([
    { dependsOn: [], number: 1, title: "First" },
    { dependsOn: [1], number: 2, title: "Second" }
  ]);
  expect(parsed.flatMap((item) => item.tasks).map(({ dependsOn, id, module: path }) => [id, path, dependsOn])).toEqual([
    ["T1", "apps/api", []],
    ["T2", "packages/client", ["T1"]],
    ["T3", "apps/web", ["T2"]]
  ]);
  expect(briefOf(parsed[0]?.tasks ?? [])).toContain("Provides: greet(name: string): string");
  expect(withTasksDone(document, new Set(["T2"])).match(/status: done/g)).toHaveLength(1);
});

test("modules follow what they depend on, also through one that is not changed", () => {
  expect(inOrder(["apps/web", "apps/api"], MODULES)).toEqual(["apps/api", "apps/web"]);
  expect(
    inOrder(
      MODULES.map((item) => item.path),
      MODULES
    )
  ).toEqual(["apps/api", "packages/client", "apps/web"]);
  const circle = [module("a", ["b"]), module("b", ["a"])];
  expect(inOrder(["a", "b"], circle)).toHaveLength(2);
});

const CRITERIA = [{ id: "AC1", text: "Greets" }];

test.each([
  ["no slices", [], MODULES, "nie ma części"],
  ["an unknown module", [slice({ modules: ["apps/mobile"] })], MODULES, "apps/mobile"],
  ["an empty slice", [slice({}), slice({ tasks: [] })], MODULES, "Część 2 nie ma zadań"],
  ["a slice that is not there", [slice({ dependsOn: [4] })], MODULES, "których nie ma: 4"],
  ["slices in a circle", [slice({ dependsOn: [2] }), slice({ dependsOn: [1] })], MODULES, "w kółko: 1 → 2 → 1"],
  ["modules in a circle", [slice({ modules: ["a"] })], [module("a", ["b"]), module("b", ["a"])], "a → b → a"]
])("a plan with %s", (_, slices, modules, problem) => {
  const parsed = parseTasks(renderTasks(slices, { ...ABOUT, modules }), modules);
  expect(planProblems(parsed, { criteria: CRITERIA, modules }).join("\n")).toContain(problem);
});

test("a plan that holds together has no problems", () => {
  const parsed = parseTasks(renderTasks([slice({})], ABOUT), MODULES);
  expect(planProblems(parsed, { criteria: CRITERIA, modules: MODULES })).toEqual([]);
});

test("the plan groups files by module and keeps its own headings", () => {
  const plan = renderPlan(
    {
      approach: "## Sneaky\n\nText",
      changes: [{ isNew: true, modulePath: "apps/api", path: "src/a.ts", why: "The greeting" }],
      contracts: "",
      risks: []
    },
    ABOUT
  );
  expect(plan).toContain("### api (module · apps/api)");
  expect(plan).toContain("- `src/a.ts` (new) — The greeting");
  expect(plan.match(/^## /gm)).toHaveLength(5);
});

test.each([
  ["Zażółć gęślą jaźń", "zazolc-gesla-jazn"],
  ["../../etc/passwd", "etc-passwd"],
  ["!!!", "feature"]
])("the folder of %s is %s", (title, slug) => {
  expect(slugOf(title)).toBe(slug);
});

test("no text of an agent can open a comment that would hide part of a document", () => {
  const research = renderResearch(
    { facts: ["<!<!---- hidden"], files: [], openQuestions: [], patterns: [], risks: [] },
    { agent: "surveyor", brief: "Greet", commit: "abcdef0123", date: "2027-01-02" }
  );

  expect(research.split("<!--")).toHaveLength(2);
  expect(research).toContain("hidden");
});
