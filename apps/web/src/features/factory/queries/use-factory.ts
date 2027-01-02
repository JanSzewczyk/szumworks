import type { FactoryState } from "@szumworks/shared/schemas/factory";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { Refresh } from "~/lib/query-client";
import { factoryQueryOptions } from "../api/query-options";

export function useFactory(refresh?: Refresh): FactoryState {
  return useSuspenseQuery({ ...factoryQueryOptions(), ...refresh }).data;
}
