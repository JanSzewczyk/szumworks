import { expect, test } from "vitest";

import { repositoryLink } from "./repository-link";

test.each(["https://github.com/acme/store.git", "https://github.com/acme/store/", "git@github.com:acme/store.git"])(
  "names and links a GitHub repository written as %s",
  (remoteUrl) => {
    expect(repositoryLink(remoteUrl)).toEqual({ href: "https://github.com/acme/store", label: "acme/store" });
  }
);

test("shows another remote as it is, without a link", () => {
  expect(repositoryLink("/srv/git/store.git")).toEqual({ href: null, label: "/srv/git/store.git" });
});
