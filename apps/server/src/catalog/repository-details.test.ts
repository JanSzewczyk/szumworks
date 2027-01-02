import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { describe, expect, test, vi } from "vitest";

import { createRepositoryDetails } from "#catalog/repository-details";

const REMOTE = "git@github.com:acme/store.git";

function answer(values: object): Result<string> {
  return [null, JSON.stringify(values)];
}

describe("repository details", () => {
  test("reads the description, the homepage and the latest release", async () => {
    const gh = vi.fn(async () =>
      answer({
        description: "A store",
        homepageUrl: "store.example.com",
        latestRelease: { tagName: "v1.2.0", url: "https://github.com/acme/store/releases/tag/v1.2.0" }
      })
    );

    const [error, details] = await createRepositoryDetails({ gh }).read(REMOTE);

    expect(error).toBeNull();
    expect(details).toEqual({
      description: "A store",
      homepage: "https://store.example.com/",
      release: { tag: "v1.2.0", url: "https://github.com/acme/store/releases/tag/v1.2.0" }
    });
    expect(gh).toHaveBeenCalledWith(["repo", "view", "acme/store", "--json", "description,homepageUrl,latestRelease"]);
  });

  test("keeps a repository without a release apart from a failure, and links no script", async () => {
    const gh = vi.fn(async () => answer({ description: "", homepageUrl: "javascript:alert(1)", latestRelease: null }));

    const [, details] = await createRepositoryDetails({ gh }).read(REMOTE);

    expect(details).toEqual({ description: null, homepage: null, release: null });
  });

  test("does not ask about a remote outside GitHub", async () => {
    const gh = vi.fn(async () => answer({}));

    const [, details] = await createRepositoryDetails({ gh }).read("git@gitlab.com:acme/store.git");

    expect(details).toEqual({ description: null, homepage: null, release: null });
    expect(gh).not.toHaveBeenCalled();
  });

  test("shares one question and asks again after a while, sooner after a failure", async () => {
    let time = 0;
    const signedOut: Result<string> = [new ServiceError(ServiceErrorCode.UNAVAILABLE, "gh is signed out"), null];
    const gh = vi.fn(async (): Promise<Result<string>> => answer({})).mockResolvedValueOnce(signedOut);
    const details = createRepositoryDetails({ gh, now: () => time });

    const [first, second] = await Promise.all([details.read(REMOTE), details.read(REMOTE)]);
    expect(first[0]?.message).toBe("gh is signed out");
    expect(second).toBe(first);
    expect(gh).toHaveBeenCalledTimes(1);

    time = 61_000;
    await details.read(REMOTE);
    time = 5 * 60_000;
    await details.read(REMOTE);
    expect(gh).toHaveBeenCalledTimes(2);

    time = 12 * 60_000;
    await details.read(REMOTE);
    expect(gh).toHaveBeenCalledTimes(3);
  });
});
