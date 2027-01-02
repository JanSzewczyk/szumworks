import { useQuery } from "@tanstack/react-query";
import { autonomyQueryOptions } from "../api/query-options";

export function useAutonomy() {
  return useQuery({ ...autonomyQueryOptions(), refetchOnMount: "always" });
}
