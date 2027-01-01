import type { FileChange } from "@szumworks/shared/schemas/run";
import { expect, test } from "vitest";

import { fileTree, folderPaths, patchLines, type TreeNode } from "./diff-view";

function change(path: string): FileChange {
  return { additions: 1, change: "modified", deletions: 0, patch: "", path };
}

function names(nodes: Array<TreeNode>): Array<unknown> {
  return nodes.map((node) => (node.children ? [node.name, names(node.children)] : node.name));
}

test("groups files in folders, joins lonely folders and puts folders first", () => {
  const tree = fileTree([
    change("a.md"),
    change("apps/web/src/b.ts"),
    change("apps/web/src/a.ts"),
    change("lib/x/y.ts")
  ]);

  expect(names(tree)).toEqual([["apps/web/src", ["a.ts", "b.ts"]], ["lib/x", ["y.ts"]], "a.md"]);
  expect(folderPaths(tree)).toEqual(["apps/web/src", "lib/x"]);
});

test("keeps a folder that has files next to folders", () => {
  const tree = fileTree([change("src/main.ts"), change("src/api/a.ts")]);

  expect(names(tree)).toEqual([["src", [["api", ["a.ts"]], "main.ts"]]]);
  expect(folderPaths(tree)).toEqual(["src", "src/api"]);
});

test("numbers the lines of every hunk on both sides", () => {
  const lines = patchLines(
    "@@ -1,2 +1,2 @@\n one\n-two\n+TWO\n@@ -10 +10,2 @@ function x()\n ten\n+eleven\n\\ No newline at end of file\n"
  );

  expect(lines.map(({ before, after, kind }) => [before, after, kind])).toEqual([
    [null, null, "hunk"],
    [1, 1, "context"],
    [2, null, "removed"],
    [null, 2, "added"],
    [null, null, "hunk"],
    [10, 10, "context"],
    [null, 11, "added"],
    [null, null, "hunk"]
  ]);
});
