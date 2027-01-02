import type { Routine } from "@szumworks/shared/schemas/routine";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { Refresh } from "~/lib/query-client";
import { routinesQueryOptions } from "../api/query-options";

export function useRoutines(refresh?: Refresh): Array<Routine> {
  return useSuspenseQuery({ ...routinesQueryOptions(), ...refresh }).data;
}
