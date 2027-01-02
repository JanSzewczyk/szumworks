import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { startGateRun } from "../api/projects";
import { projectQueryOptions } from "../api/query-options";

type Callbacks = {
  onMutate(): void;
  onError(error: Error): void;
};

export function useRunGate(projectId: string, callbacks: Callbacks) {
  return useMutation({
    mutationFn: () => unwrap(startGateRun(projectId)),
    ...callbacks,
    onSettled: () => queryClient.invalidateQueries({ queryKey: projectQueryOptions(projectId).queryKey })
  });
}
