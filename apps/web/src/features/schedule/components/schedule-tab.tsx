import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import { useFactory, useRoutines } from "~/features/factory";
import { useTeams } from "~/features/team";
import { live, REFRESH_MS } from "~/lib/query-client";
import { useCheckAction } from "../mutations/use-check-action";
import { useRoutineActions } from "../mutations/use-routine-actions";
import { ProjectSchedule } from "./project-schedule";

type ScheduleTabProps = {
  project: Project;
  /** Of this project. */
  checks: Array<Check>;
};

/** The schedule tab of the project page. */
export function ScheduleTab({ project, checks }: ScheduleTabProps) {
  const routines = useRoutines(live(REFRESH_MS));
  const { enabled: factoryEnabled } = useFactory(live(REFRESH_MS));
  const members = useTeams([project], live(REFRESH_MS));
  const check = useCheckAction();
  const routine = useRoutineActions(project.id);

  return (
    <ProjectSchedule
      checks={checks}
      factoryEnabled={factoryEnabled}
      members={members}
      onAddHunter={routine.addHunter}
      onConfigureCheck={(target, settings) => check.mutate({ check: target, settings, type: "configure" })}
      onConfigureRoutine={routine.configure}
      onRunCheck={(target) => check.mutate({ check: target, type: "run" })}
      onRunRoutine={routine.run}
      pending={routine.pending}
      project={project}
      routines={routines.filter((item) => item.projectId === project.id)}
    />
  );
}
