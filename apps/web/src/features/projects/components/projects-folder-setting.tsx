import { Button, Skeleton } from "@szum-tech/design-system";
import type { ProjectsFolder } from "@szumworks/shared/schemas/folder";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { FieldRow } from "~/components/ui/field-row";
import { useSaveProjectsFolder } from "../mutations/use-save-projects-folder";
import { useProjectsFolder } from "../queries/use-projects-folder";
import { FolderPickerDialog } from "./folder-picker-dialog";

type ProjectsFolderRowProps = {
  data: ProjectsFolder | undefined;
  error: string | null;
  children: React.ReactNode;
};

/** The main projects folder as a settings row, with what it holds. */
export function ProjectsFolderRow({ data, error, children }: ProjectsFolderRowProps) {
  const { t } = useTranslation("projects");
  const id = React.useId();

  function summary(value: ProjectsFolder): string {
    if (!value.folder) return t("mainFolder.none");
    if (value.missing) return t("mainFolder.missing");
    return [
      t("mainFolder.repositories", { count: value.repositories.length + value.added }),
      t("mainFolder.added", { count: value.added })
    ].join(", ");
  }

  return (
    <FieldRow
      description={t("mainFolder.hint")}
      error={error ? { message: error } : undefined}
      label={t("mainFolder.title")}
      labelId={id}
    >
      <div aria-labelledby={id} className="flex min-w-0 items-center gap-4 sm:justify-end" role="group">
        <div className="flex min-w-0 flex-col items-start sm:items-end sm:text-right">
          {data ? (
            <>
              {data.folder ? <code className="text-code break-all">{data.folder.label}</code> : null}
              <span className="text-mute">{summary(data)}</span>
            </>
          ) : error ? null : (
            <Skeleton className="h-9 w-32" />
          )}
        </div>
        {children}
      </div>
    </FieldRow>
  );
}

export function ProjectsFolderSetting() {
  const { t } = useTranslation("projects");
  const folder = useProjectsFolder();
  const save = useSaveProjectsFolder();
  const [choosing, setChoosing] = React.useState(false);
  const button = React.useRef<HTMLButtonElement>(null);
  const chosen = folder.data?.folder;

  return (
    <ProjectsFolderRow data={folder.data} error={folder.error?.message ?? null}>
      <Button
        aria-label={chosen ? t("mainFolder.changeLabel") : t("mainFolder.chooseLabel")}
        onClick={() => setChoosing(true)}
        ref={button}
        size="sm"
        variant="outline"
      >
        {chosen ? t("config.change") : t("mainFolder.choose")}
      </Button>
      <FolderPickerDialog
        description={t("mainFolder.dialogHint")}
        mode="folder"
        onChoose={({ path }) => save.mutateAsync(path)}
        onOpenChange={setChoosing}
        open={choosing}
        returnFocusRef={button}
        start={chosen && !folder.data?.missing ? chosen.path : "~"}
        title={t("mainFolder.title")}
      />
    </ProjectsFolderRow>
  );
}
