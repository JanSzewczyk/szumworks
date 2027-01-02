import { useQuery } from "@tanstack/react-query";
import { discoveryQueryOptions } from "../api/query-options";

export function useDiscovery() {
  return useQuery({ ...discoveryQueryOptions(), refetchOnMount: "always" });
}
