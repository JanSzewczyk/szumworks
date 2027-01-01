import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import { type Identity, IdentitySchema } from "@szumworks/shared/schemas/identity";

import { request } from "~/lib/request";

export function getIdentity(): Promise<Result<Identity>> {
  return request("Identity", ApiPath.IDENTITY, (body) => IdentitySchema.parse(body));
}
