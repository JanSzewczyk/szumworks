import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import { expect, test } from "vitest";

import { catalog, member, template } from "../test/story-data";
import { type ListedAgent, listAgents, matchAgents } from "./agent-list";

const BASE = { kind: "agent", ref: "web:developer" } as const;
const KNOWN = { catalog: catalog(BASE.ref), limits: DEFAULT_LIMITS, members: [], runs: [] };

/** An open run with its current step and who works on it. */
function run(status: RunSummary["status"], who: string, isWorking: boolean): RunSummary {
  return {
    crew: [who],
    currentStep: { kind: "build", memberId: who, memberName: who, startedAt: "2027-01-02T10:00:00.000Z" },
    flow: "task",
    flowPlan: null,
    status,
    workingIds: isWorking ? [who] : []
  } as unknown as RunSummary;
}

const working = run("running", "dev@shop", true);
const asking = run("waiting-answer", "dev@blog", false);

function marks(...agents: Array<ListedAgent>) {
  return agents.map(({ mark }) => mark?.kind ?? null);
}

test("fills in the default model and puts agents with the same role together", () => {
  const agents = listAgents(
    [template("Hunter", "specialist"), template("Judge", "reviewer", { model: "opus" }), template("Dev", "developer")],
    KNOWN
  );

  expect(agents.map(({ id, settings }) => [id, settings.model])).toEqual([
    ["Dev", "sonnet"],
    ["Judge", "opus"],
    ["Hunter", "sonnet"]
  ]);
});

test("names each project once", () => {
  const [agent] = listAgents([template("Dev", "developer", {}, ["shop", "shop", "blog"])], KNOWN);

  expect(agent?.places).toEqual(["shop", "blog"]);
});

test("says nothing about an agent nobody waits for", () => {
  const agents = listAgents([template("dev", "developer", { base: BASE })], {
    ...KNOWN,
    members: [member("dev", "shop", { enabled: false }), member("dev", "blog")]
  });

  expect(marks(...agents)).toEqual([null]);
});

test("an agent works when any of its members does", () => {
  const members = [member("dev", "blog"), member("dev", "shop"), member("other", "shop")];
  const agents = listAgents([template("dev", "developer"), template("other", "developer")], {
    ...KNOWN,
    members,
    runs: [working]
  });

  expect(marks(...agents)).toEqual(["working", null]);
});

test("waiting for the user goes before working elsewhere", () => {
  const agents = listAgents([template("dev", "developer")], {
    ...KNOWN,
    members: [member("dev", "shop"), member("dev", "blog")],
    runs: [working, asking]
  });

  expect(marks(...agents)).toEqual(["user"]);
});

test("looks for the base of an unused agent in the catalog", () => {
  const agents = listAgents(
    [
      template("gone", "developer", { base: { kind: "agent", ref: "old:developer" } }),
      template("there", "developer", { base: BASE }),
      template("command", "developer", { base: { kind: "command", ref: "npm run generate" } })
    ],
    KNOWN
  );

  expect(marks(...agents)).toEqual(["missing", null, null]);
});

test("takes the word of the members about the base, unless they have another one", () => {
  const own = { kind: "agent", ref: "developer-of-this-repository" } as const;
  const agents = listAgents(
    [
      template("local", "developer", { base: own }),
      template("gone", "developer", { base: BASE }),
      template("overridden", "developer", { base: BASE })
    ],
    {
      ...KNOWN,
      members: [
        member("local", "shop"),
        member("gone", "shop", { baseMissing: true }),
        member("overridden", "shop", { baseMissing: true, overrides: { base: own } })
      ]
    }
  );

  expect(marks(...agents)).toEqual([null, "missing", null]);
});

const LIST = listAgents(
  [
    template("Python", "developer", { base: BASE }),
    template("Linter", "reviewer", { base: { kind: "skill", ref: "web:lint" } }),
    template("Autor", "specialist", { description: "Pisze teksty" }),
    template("Generator", "developer", { base: { kind: "command", ref: "npm run generate" } })
  ],
  KNOWN
);

test.each([
  ["", "all", ["Python", "Generator", "Linter", "Autor"]],
  ["", "claude", ["Python", "Linter"]],
  ["", "own", ["Generator", "Autor"]],
  [" PYTH ", "all", ["Python"]],
  ["recenzent", "all", ["Linter"]],
  ["web:", "all", ["Python", "Linter"]],
  ["teksty", "all", ["Autor"]],
  ["python", "own", []]
] as const)("searching for '%s' among %s", (search, filter, found) => {
  expect(matchAgents(LIST, search, filter).map(({ id }) => id)).toEqual(found);
});
