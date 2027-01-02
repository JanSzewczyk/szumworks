import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Member } from "@szumworks/shared/schemas/team";
import { expect, test } from "vitest";

import { memberStatus } from "./member-state";

function member(role: Member["settings"]["role"], patch: Partial<Member> = {}): Member {
  return { enabled: true, id: role, settings: { role }, ...patch } as Member;
}

function run(patch: Partial<RunSummary>): RunSummary {
  return { crew: [], currentStep: null, flow: "task", status: "running", workingIds: [], ...patch } as RunSummary;
}

function at(kind: NonNullable<RunSummary["currentStep"]>["kind"]): RunSummary["currentStep"] {
  return { kind, memberId: null, memberName: null, startedAt: "2026-03-02T10:00:00.000Z" };
}

test("a member without an open run is free, or off", () => {
  expect(memberStatus(member("developer"), [])).toBe("idle");
  expect(memberStatus(member("developer"), [run({ crew: ["developer"], status: "merged" })])).toBe("idle");
  expect(memberStatus(member("developer", { enabled: false }), [])).toBe("off");
});

test("a member at work is working, also when switched off meanwhile", () => {
  const runs = [run({ crew: ["developer"], currentStep: at("build"), workingIds: ["developer"] })];
  expect(memberStatus(member("developer"), runs)).toBe("working");
  expect(memberStatus(member("developer", { enabled: false }), runs)).toBe("working");
});

test("the developer waits for the reviewer, then for the user", () => {
  const review = run({ crew: ["developer", "reviewer"], currentStep: at("review"), workingIds: ["reviewer"] });
  expect(memberStatus(member("developer"), [review])).toBe("waitingMember");
  const decision = run({ crew: ["developer"], currentStep: at("decision"), status: "waiting-decision" });
  expect(memberStatus(member("developer"), [decision])).toBe("waitingUser");
});

test("a member whose part is over is free while the run goes on", () => {
  const approval = run({
    crew: ["architect", "researcher"],
    currentStep: at("plan-approval"),
    flow: "feature",
    status: "waiting-decision"
  });
  expect(memberStatus(member("researcher"), [approval])).toBe("idle");
  expect(memberStatus(member("architect"), [approval])).toBe("waitingUser");
});

test("nobody waits for a member or for you in a run that waits for a limit", () => {
  const limited = run({ crew: ["developer"], currentStep: at("build"), status: "waiting-limit" });
  expect(memberStatus(member("developer"), [limited])).toBe("idle");
});
