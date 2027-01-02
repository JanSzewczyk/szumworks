import { useNavigate } from "@tanstack/react-router";

import { AddProjectWizard } from "../components/add-project-wizard";
import { useAddProject } from "../mutations/use-add-project";
import { useCloneRepository } from "../mutations/use-clone-repository";
import { useSaveProjectsFolder } from "../mutations/use-save-projects-folder";
import { useScanRepository } from "../mutations/use-scan-repository";
import { useProfiles } from "../queries/use-profiles";
import { useProjectsFolder } from "../queries/use-projects-folder";
import { ProjectsPage } from "./projects-page";

/** The list of projects with the wizard that adds one open over it. */
export function NewProjectPage() {
  const profiles = useProfiles();
  const folder = useProjectsFolder();
  const navigate = useNavigate();
  const scan = useScanRepository();
  const clone = useCloneRepository();
  const saveFolder = useSaveProjectsFolder();
  const add = useAddProject({
    onAdded: (project) => navigate({ params: { projectId: project.id }, to: "/projects/$projectId" })
  });

  return (
    <>
      <ProjectsPage />
      <AddProjectWizard
        folder={{ data: folder.data, error: folder.error?.message ?? null }}
        onAdd={add.mutateAsync}
        onChooseFolder={saveFolder.mutateAsync}
        onClone={(url, targetPath) => clone.mutateAsync({ targetPath, url })}
        onClose={() => void navigate({ to: "/projects" })}
        onScan={(path, branch) => scan.mutateAsync({ path, ...(branch ? { branch } : {}) })}
        profiles={profiles}
      />
    </>
  );
}
