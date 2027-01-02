import type { BoardStatus } from "@szumworks/shared/schemas/board";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { Refresh } from "~/lib/query-client";
import { boardQueryOptions } from "../api/query-options";

export function useBoard(refresh?: Refresh): BoardStatus {
  return useSuspenseQuery({ ...boardQueryOptions(), ...refresh }).data;
}
