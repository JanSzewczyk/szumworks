import { getLogger } from "@logtape/logtape";
import { type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import type { RepositoryDetails } from "@szumworks/shared/schemas/activity";
import i18next from "i18next";
import { z } from "zod";

import { type Gh, repositorySlug } from "#scheduler/github";

const log = getLogger(["app", "catalog", "github"]);

const KEEP_MS = 10 * 60_000;
/** A failure is asked again soon, so signing in to `gh` shows without a restart. */
const KEEP_FAILED_MS = 60_000;

const NOTHING: RepositoryDetails = { description: null, homepage: null, release: null };

const Answer = z.object({
  description: z.string().nullish(),
  homepageUrl: z.string().nullish(),
  latestRelease: z.object({ tagName: z.string(), url: z.string() }).nullish()
});

/** GitHub takes any text as a homepage; only an address of a web page may become a link. */
function webAddress(value: string | null | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  const url = URL.parse(text.includes(":") ? text : `https://${text}`);
  return url && (url.protocol === "https:" || url.protocol === "http:") ? url.href : null;
}

export type RepositoryDetailsReader = ReturnType<typeof createRepositoryDetails>;

export function createRepositoryDetails({ gh, now = () => Date.now() }: { gh: Gh; now?(): number }) {
  const cache = new Map<string, { until: number; answer: Promise<Result<RepositoryDetails>> }>();

  async function ask(slug: string): Promise<Result<RepositoryDetails>> {
    const [error, output] = await gh(["repo", "view", slug, "--json", "description,homepageUrl,latestRelease"]);
    if (error) return [error, null];
    try {
      const { description, homepageUrl, latestRelease } = Answer.parse(JSON.parse(output));
      return [
        null,
        {
          description: description?.trim() || null,
          homepage: webAddress(homepageUrl),
          release: latestRelease ? { tag: latestRelease.tagName, url: latestRelease.url } : null
        }
      ];
    } catch (cause) {
      return [new ServiceError(ServiceErrorCode.INTERNAL, i18next.t("errors:githubUnknownFormat"), { cause }), null];
    }
  }

  return {
    /** Calls for the same repository share one question. */
    read(remoteUrl: string | null): Promise<Result<RepositoryDetails>> {
      const slug = repositorySlug(remoteUrl);
      if (!slug) return Promise.resolve([null, NOTHING]);
      const kept = cache.get(slug);
      if (kept && kept.until > now()) return kept.answer;
      const answer = ask(slug);
      const entry = { answer, until: Number.POSITIVE_INFINITY };
      cache.set(slug, entry);
      void answer.then(([error]) => {
        entry.until = now() + (error ? KEEP_FAILED_MS : KEEP_MS);
        if (error) log.warn("Read repository details failed", { error, errorCode: error.code, slug });
      });
      return answer;
    }
  };
}
