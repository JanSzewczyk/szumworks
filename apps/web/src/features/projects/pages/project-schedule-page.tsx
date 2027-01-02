import { ScheduleTab, useWatchedChecks } from "~/features/schedule";
import { useWatchedProject } from "../queries/use-project";

export function ProjectSchedulePage({ projectId }: { projectId: string }) {
  const { project } = useWatchedProject(projectId);
  const checks = useWatchedChecks();

  return <ScheduleTab checks={checks.filter((check) => check.projectId === project.id)} project={project} />;
}
