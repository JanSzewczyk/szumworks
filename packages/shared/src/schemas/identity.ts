import { z } from "zod";

/** The GitHub account the app works with; `null` when GitHub did not say. */
export const IdentitySchema = z
  .object({
    avatarUrl: z.url({ protocol: /^https$/ }),
    login: z.string(),
    /** The login when the account has no name. */
    name: z.string()
  })
  .nullable();

export type Identity = z.infer<typeof IdentitySchema>;
