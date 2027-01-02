const GITHUB = /^(?:https:\/\/github\.com\/|git@github\.com:)([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;

export type RepositoryQuery =
  | { kind: "github"; url: string; slug: string; name: string }
  | { kind: "path"; path: string }
  | { kind: "name"; text: string };

/** What the wizard's search field holds: a GitHub address, a folder's path, or part of a repository's name. */
export function repositoryQuery(input: string): RepositoryQuery {
  const text = input.trim();
  const [, owner, name] = GITHUB.exec(text) ?? [];
  if (owner && name) return { kind: "github", name, slug: `${owner}/${name}`, url: text };
  if (text === "~" || text.startsWith("~/") || text.startsWith("/")) return { kind: "path", path: text };
  return { kind: "name", text };
}

/** The last part of a path, for a heading. */
export function folderName(path: string): string {
  return path.replace(/\/+$/, "").split("/").at(-1) || path;
}
