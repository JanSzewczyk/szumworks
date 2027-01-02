import { useSwitchProject } from "~/features/factory";
import { useRuns } from "~/features/runs";
import { useWatchedChecks } from "~/features/schedule";
import { useTasks } from "~/features/tasks";
import { attention, working } from "~/utils/attention";
import { PointFolderButton } from "../components/point-folder-button";
import { ProjectOverview } from "../components/project-overview";
import { useActivity } from "../queries/use-activity";
import { useWatchedProject } from "../queries/use-project";
import { useRepositoryDetails } from "../queries/use-repository-details";

export function ProjectOverviewPage({ projectId }: { projectId: string }) {
  const { project, latestRun } = useWatchedProject(projectId);
  const tasks = useTasks();
  const checks = useWatchedChecks();
  const runs = useRuns();
  const { projects, weeks } = useActivity();
  const details = useRepositoryDetails(project);
  const serve = useSwitchProject();

  return (
    <ProjectOverview
      activity={projects.find((item) => item.projectId === project.id)}
      checks={checks.filter((check) => check.projectId === project.id)}
      details={details.data}
      latestRun={latestRun}
      onSwitchOn={() => serve.mutate({ enabled: true, project })}
      pointFolder={<PointFolderButton project={project} />}
      project={project}
      reasons={attention({ checks, projects: [project], runs, tasks })[0]?.reasons ?? []}
      switching={serve.isPending}
      tasks={tasks.filter((task) => task.projectId === project.id)}
      weeks={weeks}
      working={working(runs.filter((run) => run.projectId === project.id))}
    />
  );
}
