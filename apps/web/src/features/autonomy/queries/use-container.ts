import { useQuery } from "@tanstack/react-query";
import { containerQueryOptions } from "../api/query-options";

export function useContainer() {
  return useQuery({ ...containerQueryOptions(), refetchOnMount: "always" });
}
