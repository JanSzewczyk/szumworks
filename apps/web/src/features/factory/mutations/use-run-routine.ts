import { toast } from "@szum-tech/design-system";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { Run } from "@szumworks/shared/schemas/run";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { runRoutine } from "../api/factory";
import { routinesQueryOptions } from "../api/query-options";

export function useRunRoutine(projectId: string, { onStarted }: { onStarted(run: Run): Promise<void> }) {
  return useMutation({
    mutationFn: ({ kind }: Routine) => unwrap(runRoutine(projectId, kind)),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: routinesQueryOptions().queryKey }),
    onSuccess: onStarted
  });
}
