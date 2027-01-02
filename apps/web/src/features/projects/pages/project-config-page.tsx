import { toast } from "@szum-tech/design-system";
import { useTranslation } from "react-i18next";
import { ConfigTab } from "../components/config-tab";
import { ImprovementsCard } from "../components/improvements-card";
import { MergingCard } from "../components/merging-card";
import { RescanDialog } from "../components/rescan-dialog";
import { useUpdateProject } from "../mutations/use-update-project";
import { useWatchedProject } from "../queries/use-project";
import { useRepositoryDetails } from "../queries/use-repository-details";
import { useRescan } from "../utils/use-rescan";

export function ProjectConfigPage({ projectId }: { projectId: string }) {
  const { t } = useTranslation("common");
  const { project } = useWatchedProject(projectId);
  const details = useRepositoryDetails(project);
  const save = useUpdateProject(project.id, { onSaved: () => void toast.success(t("savedChanges")) });
  const { dialog, open: rescanning, rescan } = useRescan(project);

  return (
    <>
      <ConfigTab
        autonomy={
          <>
            <MergingCard projectId={project.id} />
            <ImprovementsCard projectId={project.id} />
          </>
        }
        describedOnGitHub={Boolean(details.data?.description)}
        onRescan={rescan}
        onSave={save.mutateAsync}
        project={project}
      />
      {rescanning ? <RescanDialog {...dialog} onSave={save.mutateAsync} project={project} /> : null}
    </>
  );
}
