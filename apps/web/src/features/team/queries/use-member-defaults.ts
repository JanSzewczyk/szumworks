import type { Limits } from "@szumworks/shared/schemas/team";
import { useSuspenseQuery } from "@tanstack/react-query";
import { memberDefaultsQueryOptions } from "../api/query-options";

export function useMemberDefaults(): Limits {
  return useSuspenseQuery(memberDefaultsQueryOptions()).data;
}
