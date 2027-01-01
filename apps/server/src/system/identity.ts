import { getLogger } from "@logtape/logtape";
import { type Identity, IdentitySchema } from "@szumworks/shared/schemas/identity";
import { z } from "zod";

import type { Gh } from "#scheduler/github";

const log = getLogger(["app", "identity"]);

const KEEP_MS = 60 * 60_000;

const GithubUser = z.object({ avatar_url: z.string(), login: z.string(), name: z.string().nullable() });

export type IdentityReader = ReturnType<typeof createIdentityReader>;

export function createIdentityReader({ gh, now = Date.now }: { gh: Gh; now?(): number }) {
  let last: { at: number; identity: Identity } | undefined;

  return {
    /** Who the user is on GitHub. Without an answer it is `null`, and the next call asks again. */
    async read(): Promise<Identity> {
      if (last && now() - last.at < KEEP_MS) return last.identity;
      const [error, output] = await gh(["api", "user"]);
      if (error) {
        log.warn("Read GitHub identity failed", { error });
        return null;
      }
      try {
        const { avatar_url, login, name } = GithubUser.parse(JSON.parse(output));
        const identity = IdentitySchema.parse({ avatarUrl: avatar_url, login, name: name?.trim() || login });
        last = { at: now(), identity };
        return identity;
      } catch (parseError) {
        log.warn("Read GitHub identity failed", { error: parseError });
        return null;
      }
    }
  };
}
