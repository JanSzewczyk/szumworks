import type { Profile } from "@szumworks/shared/schemas/profile";
import { useSuspenseQuery } from "@tanstack/react-query";
import { profilesQueryOptions } from "../api/query-options";

export function useProfiles(): Array<Profile> {
  return useSuspenseQuery(profilesQueryOptions()).data;
}
