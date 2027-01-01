import type { FileChange } from "@szumworks/shared/schemas/run";

export type TreeNode = { name: string; path: string } & (
  | { change: FileChange; children?: never }
  | { change?: never; children: Array<TreeNode> }
);

/** Changed files grouped in folders. A folder with nothing but one folder in it is joined with it. */
export function fileTree(changes: Array<FileChange>, parent = ""): Array<TreeNode> {
  const folders = new Map<string, Array<FileChange>>();
  const files: Array<TreeNode> = [];
  for (const change of changes) {
    const [name = "", ...rest] = change.path.slice(parent.length).split("/");
    if (rest.length === 0) files.push({ change, name, path: change.path });
    else folders.set(name, [...(folders.get(name) ?? []), change]);
  }
  const nested = [...folders].map(([name, inside]): TreeNode => {
    const path = `${parent}${name}`;
    const children = fileTree(inside, `${path}/`);
    const [only] = children;
    return children.length === 1 && only?.children
      ? { ...only, name: `${name}/${only.name}` }
      : { children, name, path };
  });
  function byName(a: TreeNode, b: TreeNode): number {
    return a.name.localeCompare(b.name);
  }
  return [...nested.sort(byName), ...files.sort(byName)];
}

export function folderPaths(nodes: Array<TreeNode>): Array<string> {
  return nodes.flatMap((node) => (node.children ? [node.path, ...folderPaths(node.children)] : []));
}

export type PatchLine = {
  /** Place in the patch, which tells equal lines apart. */
  id: number;
  kind: "added" | "context" | "hunk" | "removed";
  /** Number of the line before and after the change. */
  before: number | null;
  after: number | null;
  text: string;
};

/** Lines of a unified diff with their numbers. */
export function patchLines(patch: string): Array<PatchLine> {
  let before = 0;
  let after = 0;
  return patch
    .replace(/\n$/, "")
    .split("\n")
    .map((text, id): PatchLine => {
      const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(text);
      if (hunk) {
        before = Number(hunk[1]);
        after = Number(hunk[2]);
        return { after: null, before: null, id, kind: "hunk", text };
      }
      if (text.startsWith("+")) return { after: after++, before: null, id, kind: "added", text };
      if (text.startsWith("-")) return { after: null, before: before++, id, kind: "removed", text };
      /** "\ No newline at end of file" is not a line of either version. */
      if (text.startsWith("\\")) return { after: null, before: null, id, kind: "hunk", text };
      return { after: after++, before: before++, id, kind: "context", text };
    });
}
