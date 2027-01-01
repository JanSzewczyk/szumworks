import { ApiPath } from "@szumworks/shared/api";
import { type Identity, IdentitySchema } from "@szumworks/shared/identity";
import type { Result } from "@szumworks/shared/service-error";

import { request } from "./request";

export function getIdentity(): Promise<Result<Identity>> {
  return request("Identity", ApiPath.IDENTITY, (body) => IdentitySchema.parse(body));
}
