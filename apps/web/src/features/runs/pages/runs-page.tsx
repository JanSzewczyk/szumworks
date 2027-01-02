import { useTranslation } from "react-i18next";
import { useProjects } from "~/features/projects";
import { RunList } from "../components/run-list";
import { useRuns } from "../queries/use-runs";

type RunsPageProps = {
  /** The project the list is narrowed to, from the address. */
  projectId: string | undefined;
  onProjectChange(projectId: string | undefined): void;
};

export function RunsPage({ projectId, onProjectChange }: RunsPageProps) {
  const { t } = useTranslation("runs");
  const projects = useProjects();
  /** A project that is gone narrows nothing. */
  const project = projects.find((item) => item.id === projectId);
  const runs = useRuns(project?.id);

  return (
    <>
      <h1 className="text-heading-h1">{t("title")}</h1>
      <RunList onProjectChange={onProjectChange} projectId={project?.id} projects={projects} runs={runs} />
    </>
  );
}
