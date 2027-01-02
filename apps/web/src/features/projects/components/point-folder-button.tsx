import { Button, toast } from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { useUpdateProject } from "../mutations/use-update-project";
import { FolderPickerDialog } from "./folder-picker-dialog";

type PointFolderButtonProps = {
  project: Pick<Project, "id" | "name" | "path">;
};

/** For a project whose folder is gone: opens the folder browser and saves where the repository is now. */
export function PointFolderButton({ project }: PointFolderButtonProps) {
  const { t } = useTranslation(["projects", "common"]);
  const save = useUpdateProject(project.id, { onSaved: () => void toast.success(t("common:savedChanges")) });
  const [open, setOpen] = React.useState(false);
  const button = React.useRef<HTMLButtonElement>(null);

  return (
    <>
      <Button onClick={() => setOpen(true)} ref={button} size="sm" variant="outline">
        {t("attention.kinds.no-folder.action")}
      </Button>
      <FolderPickerDialog
        description={t("folders.pointHint")}
        mode="repository"
        onChoose={({ path }) => save.mutateAsync((current) => ({ ...current, path }))}
        onOpenChange={setOpen}
        open={open}
        ownPath={project.path}
        returnFocusRef={button}
        title={t("folders.point", { name: project.name })}
      />
    </>
  );
}
