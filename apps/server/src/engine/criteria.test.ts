import type { AgentResult } from "@szumworks/shared/schemas/run";
import { expect, test } from "vitest";
import { criterionNumbers, withPositions } from "#engine/criteria";

function judged(...criteria: Array<[number, boolean]>): AgentResult {
  return {
    blockedReason: null,
    criteria: criteria.map(([criterion, met]) => ({ criterion, evidence: `About ${criterion}`, met, proofs: [] })),
    findings: [],
    notes: "",
    question: null,
    status: "done",
    summary: ""
  } as unknown as AgentResult;
}

test("criteria are called by their own numbers, or by their place when they have none", () => {
  expect(criterionNumbers(["AC1: a", "AC7: b", "AC8: c"])).toEqual([1, 7, 8]);
  expect(criterionNumbers(["AC7: a", "It greets"])).toEqual([1, 2]);
  expect(criterionNumbers(["AC1: a", "AC1: b"])).toEqual([1, 2]);
});

test("a judgement lands on the criterion it is about when a slice skips some numbers", () => {
  const { criteria, findings } = withPositions(judged([7, true], [8, false]), ["AC1: a", "AC7: b", "AC8: c"]);

  expect(criteria.map(({ criterion, met }) => [criterion, met])).toEqual([
    [2, true],
    [3, false]
  ]);
  expect(findings).toEqual([]);
});

test("praise for an unknown criterion counts for nothing, and an objection to one is kept", () => {
  const { criteria, findings } = withPositions(judged([2, true], [5, false]), ["AC1: a", "AC7: b"]);

  expect(criteria).toEqual([]);
  expect(findings).toEqual([{ file: null, line: null, severity: "blocking", text: "About 5" }]);
});
