import type { Routine, RoutineSettings } from "@szumworks/shared/schemas/routine";
import { useNavigate } from "@tanstack/react-router";
import { useConfigureRoutine, useRunRoutine } from "~/features/factory";
import { useAddHunter } from "~/features/team";

/** What can be done with the recurring work of a project; a run started by hand is opened. */
export function useRoutineActions(projectId: string) {
  const navigate = useNavigate();
  const configure = useConfigureRoutine(projectId);
  const start = useRunRoutine(projectId, {
    onStarted: ({ id }) => navigate({ params: { runId: id }, to: "/runs/$runId" })
  });
  const hire = useAddHunter(projectId);

  return {
    addHunter: () => hire.mutate(),
    configure: ({ kind }: Routine, settings: RoutineSettings) => configure.mutate({ kind, settings }),
    pending: hire.isPending || start.isPending,
    run: (routine: Routine) => start.mutate(routine)
  };
}
