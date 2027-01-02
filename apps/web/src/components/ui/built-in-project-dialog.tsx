import type { Project } from "@szumworks/shared/schemas/project";
import type * as React from "react";

import { changeButtonId } from "~/utils/change-button-id";
import { FormDialog, FormDialogBody } from "./form-dialog";

type BuiltInProjectDialogProps = {
  project: Pick<Project, "id" | "name">;
  hint: string;
  saving: boolean;
  onSubmit(event: React.FormEvent): void;
  onClose(): void;
  children: React.ReactNode;
};

/** What a built-in agent does in one project. The address says whether it is open. */
export function BuiltInProjectDialog({ project, saving, children, ...props }: BuiltInProjectDialogProps) {
  return (
    <FormDialog
      {...props}
      isSaving={saving}
      onReturnFocus={() => document.getElementById(changeButtonId(project.id))?.focus()}
      title={project.name}
    >
      <FormDialogBody>{children}</FormDialogBody>
    </FormDialog>
  );
}
