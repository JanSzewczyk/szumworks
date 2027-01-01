import { expect, test } from "vitest";

import { documentBlocks, inlineViews } from "./document-view";

test("headings, criteria, code and paragraphs of a document", () => {
  const document = [
    "<!-- surveyor -->",
    "# Feature: Greeting",
    "",
    "**Status:** draft",
    "**Size:** S",
    "---",
    "## Acceptance criteria",
    "",
    "- [ ] AC1: greets",
    "- [x] AC2: falls back",
    "",
    "- plain",
    "```",
    "# not a heading",
    "```"
  ].join("\n");

  expect(documentBlocks(document).map(({ id, ...block }) => block)).toEqual([
    { kind: "heading", level: 1, text: "Feature: Greeting" },
    { kind: "paragraph", text: "**Status:** draft\n**Size:** S" },
    { kind: "heading", level: 2, text: "Acceptance criteria" },
    {
      items: [
        { id: 8, isMet: false, text: "AC1: greets" },
        { id: 9, isMet: true, text: "AC2: falls back" }
      ],
      kind: "list"
    },
    { items: [{ id: 11, isMet: null, text: "plain" }], kind: "list" },
    { kind: "code", text: "# not a heading" }
  ]);
});

test("bold and code inside a line, and a lone mark left as it is", () => {
  expect(inlineViews("Use `a.ts` and **never** 2 * 3").map(({ kind, text }) => [kind, text])).toEqual([
    ["text", "Use "],
    ["code", "a.ts"],
    ["text", " and "],
    ["bold", "never"],
    ["text", " 2 * 3"]
  ]);
});

test("only a note on a line of its own is left out", () => {
  const document = "Keep <!-- this --> visible\n<!-- never closed";

  expect(documentBlocks(document).map(({ id, ...block }) => block)).toEqual([{ kind: "paragraph", text: document }]);
});
