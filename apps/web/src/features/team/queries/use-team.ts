import type { Member } from "@szumworks/shared/schemas/team";
import { useSuspenseQuery } from "@tanstack/react-query";
import { teamQueryOptions } from "../api/query-options";

export function useTeam(projectId: string): Array<Member> {
  return useSuspenseQuery(teamQueryOptions(projectId)).data;
}
