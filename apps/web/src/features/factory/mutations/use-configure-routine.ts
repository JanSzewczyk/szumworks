import { toast } from "@szum-tech/design-system";
import type { Routine, RoutineSettings } from "@szumworks/shared/schemas/routine";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { configureRoutine } from "../api/factory";
import { routinesQueryOptions } from "../api/query-options";

export function useConfigureRoutine(projectId: string) {
  return useMutation({
    mutationFn: ({ kind, settings }: { kind: Routine["kind"]; settings: RoutineSettings }) =>
      unwrap(configureRoutine(projectId, kind, settings)),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: routinesQueryOptions().queryKey })
  });
}
