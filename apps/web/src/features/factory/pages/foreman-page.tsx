import { Tabs, TabsContent, TabsList, TabsTrigger } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import { useTranslation } from "react-i18next";
import { useProjects } from "~/features/projects";
import { useRuns } from "~/features/runs";
import { useTasks } from "~/features/tasks";
import { useAddHunter, useTeam } from "~/features/team";
import { live, REFRESH_MS } from "~/lib/query-client";
import { useNow } from "~/utils/use-now";
import { ForemanConfig } from "../components/foreman-config";
import { ForemanHeader } from "../components/foreman-header";
import { ForemanOverview } from "../components/foreman-overview";
import { ForemanProjectDialog } from "../components/foreman-project-dialog";
import { changeButtonId } from "../components/foreman-projects";
import { useSaveForemanProject } from "../mutations/use-save-foreman-project";
import { useSwitchFactory } from "../mutations/use-switch-factory";
import { useFactory } from "../queries/use-factory";
import { useRoutines } from "../queries/use-routines";
import { FOREMAN_TABS, type ForemanTab, parseForemanTab } from "../utils/foreman-tab";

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
      onClosed={() => document.getElementById(changeButtonId(project.id))?.focus()}
      onSave={save.mutateAsync}
      project={project}
    />
  );
}

type ForemanPageProps = {
  tab: ForemanTab;
  onTabChange(tab: ForemanTab): void;
  /** The project whose dialog is open. */
  projectId?: string | undefined;
  onProjectClose(): void;
};

export function ForemanPage({ tab, onTabChange, projectId, onProjectClose }: ForemanPageProps) {
  const { t } = useTranslation("factory");
  const factory = useFactory(live(FACTORY_REFRESH_MS));
  /** At the same pace: the state names runs that have just begun. */
  const runs = useRuns(undefined, live(FACTORY_REFRESH_MS));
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
      <Tabs className="gap-8" onValueChange={(next) => onTabChange(parseForemanTab(next))} value={tab}>
        <TabsList className="border-border w-full justify-start border-b" variant="line">
          {FOREMAN_TABS.map((item) => (
            <TabsTrigger className="flex-none" key={item} value={item}>
              {t(`tabs.${item}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent className="flex flex-col gap-6" value="overview">
          <ForemanOverview
            factory={factory}
            now={now}
            projects={projects}
            routines={routines}
            runs={runs}
            tasks={tasks}
          />
        </TabsContent>
        {/* Kept mounted, so changing the tab does not drop what was typed and not saved. */}
        <TabsContent className="flex flex-col gap-10 data-[state=inactive]:hidden" forceMount value="config">
          <ForemanConfig factory={factory} projects={projects} routines={routines} />
        </TabsContent>
      </Tabs>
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
