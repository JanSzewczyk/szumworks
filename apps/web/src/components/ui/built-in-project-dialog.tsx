import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { changeButtonId } from "~/utils/change-button-id";

type BuiltInProjectDialogProps = {
  project: Pick<Project, "id" | "name">;
  hint: string;
  saving: boolean;
  onSubmit(event: React.FormEvent): void;
  onClose(): void;
  children: React.ReactNode;
};

/** What a built-in agent does in one project. Open as long as it is rendered: the address says so. */
export function BuiltInProjectDialog({
  project,
  hint,
  saving,
  onSubmit,
  onClose,
  children
}: BuiltInProjectDialogProps) {
  const { t } = useTranslation("common");

  return (
    <Dialog onOpenChange={(open) => (open || saving ? undefined : onClose())} open>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          document.getElementById(changeButtonId(project.id))?.focus();
        }}
        /** A click beside the dialog would drop what was chosen. */
        onInteractOutside={(event) => event.preventDefault()}
        width="3xl"
      >
        <DialogHeader className="border-border -mx-4 border-b px-4 pb-4">
          <DialogTitle className="text-heading-h3">{project.name}</DialogTitle>
          <DialogDescription>{hint}</DialogDescription>
        </DialogHeader>
        <form className="flex min-w-0 flex-col gap-4" noValidate onSubmit={onSubmit}>
          <div className="-mx-4 flex max-h-[60vh] flex-col gap-6 overflow-y-auto px-4 py-1">{children}</div>
          <DialogFooter className="sm:justify-between">
            <DialogClose asChild>
              <Button disabled={saving} variant="ghost">
                {t("cancel")}
              </Button>
            </DialogClose>
            <Button loading={saving} type="submit">
              {t("saveChanges")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
