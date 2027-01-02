import { CloneRequestSchema } from "@szumworks/shared/schemas/project";
import { describe, expect, test } from "vitest";

import { folderName, repositoryQuery } from "./repository-query";

describe("repositoryQuery", () => {
  test.each([
    "https://github.com/acme/store",
    "https://github.com/acme/store/",
    "https://github.com/acme/store.git",
    "git@github.com:acme/store.git",
    "  https://github.com/acme/store  "
  ])("takes %s as a repository to clone into `store`", (input) => {
    const query = repositoryQuery(input);

    expect(query).toMatchObject({ kind: "github", name: "store", slug: "acme/store" });
    /** The server takes what is sent. */
    expect(CloneRequestSchema.shape.url.safeParse(query.kind === "github" ? query.url : "").success).toBe(true);
  });

  test("keeps dots in a name", () => {
    expect(repositoryQuery("https://github.com/acme/store.js")).toMatchObject({ name: "store.js" });
  });

  test.each(["~", "~/Projects/store", "/srv/store"])("takes %s as a path", (input) => {
    expect(repositoryQuery(input)).toEqual({ kind: "path", path: input });
  });

  test.each(["", "store", "https://github.com/acme", "https://example.com/acme/store"])(
    "takes %j as part of a name",
    (input) => {
      expect(repositoryQuery(input)).toEqual({ kind: "name", text: input });
    }
  );
});

describe("folderName", () => {
  test.each([
    ["~/Projects/store", "store"],
    ["/srv/store/", "store"],
    ["~", "~"]
  ])("names %s %s", (path, name) => {
    expect(folderName(path)).toBe(name);
  });
});
