import type { Improvement } from "@szumworks/shared/schemas/improvement";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { Refresh } from "~/lib/query-client";
import { improvementsQueryOptions } from "../api/query-options";

export function useImprovements(refresh?: Refresh): Array<Improvement> {
  return useSuspenseQuery({ ...improvementsQueryOptions(), ...refresh }).data;
}
