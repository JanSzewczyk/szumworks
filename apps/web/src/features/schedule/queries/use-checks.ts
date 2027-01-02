import type { Check } from "@szumworks/shared/schemas/check";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { Refresh } from "~/lib/query-client";
import { checksQueryOptions } from "../api/query-options";

export function useChecks(refresh?: Refresh): Array<Check> {
  return useSuspenseQuery({ ...checksQueryOptions(), ...refresh }).data;
}
