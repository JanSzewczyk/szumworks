import type { Identity } from "@szumworks/shared/schemas/identity";
import { useQuery } from "@tanstack/react-query";
import { identityQueryOptions } from "../api/query-options";

export function useIdentity(): Identity | undefined {
  return useQuery(identityQueryOptions()).data;
}
