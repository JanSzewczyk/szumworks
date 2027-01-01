import { ApiPath, type Identity, IdentitySchema, type Result } from "@szumworks/shared";

import { request } from "./request.ts";

export function getIdentity(): Promise<Result<Identity>> {
  return request("Identity", ApiPath.IDENTITY, (body) => IdentitySchema.parse(body));
}
