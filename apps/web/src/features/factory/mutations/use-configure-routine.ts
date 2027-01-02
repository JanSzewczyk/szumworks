import { toast } from "@szum-tech/design-system";
import type { Routine, RoutineSettings } from "@szumworks/shared/schemas/routine";
import { useMutation } from "@tanstack/react-query";
import { queryClient, unwrap } from "~/lib/query-client";
import { configureRoutine } from "../api/factory";
import { routinesQueryOptions } from "../api/query-options";

export function useConfigureRoutine(projectId: string) {
  const { queryKey } = routinesQueryOptions();

  return useMutation({
    mutationFn: ({ kind, settings }: { kind: Routine["kind"]; settings: RoutineSettings }) =>
      unwrap(configureRoutine(projectId, kind, settings)),
    onError: (error) => toast.error(error.message),
    /** Every save sends all settings, so the next one has to start from what was just chosen. */
    async onMutate({ kind, settings }) {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, (routines) =>
        routines?.map((routine) =>
          routine.projectId === projectId && routine.kind === kind ? { ...routine, ...settings } : routine
        )
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey })
  });
}
