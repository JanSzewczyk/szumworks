import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import { BuiltInTabs } from "~/components/ui/built-in-tabs";
import { useProjects } from "~/features/projects";
import { useRuns } from "~/features/runs";
import { useTasks } from "~/features/tasks";
import { useAddHunter, useTeam } from "~/features/team";
import { useWork } from "~/features/work";
import { live, REFRESH_MS } from "~/lib/query-client";
import type { BuiltInTab } from "~/utils/built-in-tab";
import { useNow } from "~/utils/use-now";
import { ForemanConfig } from "../components/foreman-config";
import { ForemanHeader } from "../components/foreman-header";
import { ForemanOverview } from "../components/foreman-overview";
import { ForemanProjectDialog } from "../components/foreman-project-dialog";
import { useSaveForemanProject } from "../mutations/use-save-foreman-project";
import { useSwitchFactory } from "../mutations/use-switch-factory";
import { useFactory } from "../queries/use-factory";
import { useRoutines } from "../queries/use-routines";

/** The factory acts on its own, so its state is asked for more often. */
const FACTORY_REFRESH_MS = 3000;

type ProjectDialogProps = {
  project: Project;
  routines: Array<Routine>;
  onClose(): void;
};

function ProjectDialog({ project, ...props }: ProjectDialogProps) {
  const members = useTeam(project.id);
  const hire = useAddHunter(project.id);
  const save = useSaveForemanProject(project);

  return (
    <ForemanProjectDialog
      {...props}
      addingHunter={hire.isPending}
      members={members}
      onAddHunter={() => hire.mutate()}
      onSave={save.mutateAsync}
      project={project}
    />
  );
}

type ForemanPageProps = {
  tab: BuiltInTab;
  onTabChange(tab: BuiltInTab): void;
  /** The project whose dialog is open. */
  projectId?: string | undefined;
  onProjectClose(): void;
};

export function ForemanPage({ tab, onTabChange, projectId, onProjectClose }: ForemanPageProps) {
  const factory = useFactory(live(FACTORY_REFRESH_MS));
  /** At the same pace: the state names runs that have just begun. */
  const runs = useRuns(undefined, live(FACTORY_REFRESH_MS));
  const work = useWork(live(FACTORY_REFRESH_MS));
  const routines = useRoutines(live(REFRESH_MS));
  const projects = useProjects(live(REFRESH_MS));
  const tasks = useTasks();
  const now = useNow(false);
  const toggle = useSwitchFactory();
  const project = projects.find((item) => item.id === projectId);

  return (
    <>
      <ForemanHeader
        enabled={factory.enabled}
        onSwitch={(enabled) => toggle.mutate(enabled)}
        pending={toggle.isPending}
      />
      <BuiltInTabs
        config={<ForemanConfig factory={factory} projects={projects} routines={routines} />}
        onTabChange={onTabChange}
        overview={
          <ForemanOverview factory={factory} now={now} projects={projects} runs={runs} tasks={tasks} work={work} />
        }
        tab={tab}
      />
      {project ? (
        <ProjectDialog
          key={project.id}
          onClose={onProjectClose}
          project={project}
          routines={routines.filter((routine) => routine.projectId === project.id)}
        />
      ) : null}
    </>
  );
}
