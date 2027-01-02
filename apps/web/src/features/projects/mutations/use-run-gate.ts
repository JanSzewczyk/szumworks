import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { startGateRun } from "../api/projects";
import { projectQueryOptions } from "../api/query-options";

export function useRunGate(projectId: string) {
  return useMutation({
    mutationFn: () => unwrap(startGateRun(projectId)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: projectQueryOptions(projectId).queryKey })
  });
}
