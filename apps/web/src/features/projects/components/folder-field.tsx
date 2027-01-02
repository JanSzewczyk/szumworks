import { Button, Field, FieldError, FieldLabel, Input } from "@szum-tech/design-system";
import type { ProjectInput } from "@szumworks/shared/schemas/project";
import * as React from "react";
import { type Control, useController } from "react-hook-form";
import { useTranslation } from "react-i18next";

import type { ProjectValues } from "../schemas/project-form-values";
import { FolderPickerDialog } from "./folder-picker-dialog";

type FolderFieldProps = {
  control: Control<ProjectValues, unknown, ProjectInput>;
  /** The folder the project has: it counts as added, and is still a valid choice. */
  ownPath: string;
};

/** The project's folder: typed, or picked in the folder browser. */
export function FolderField({ control, ownPath }: FolderFieldProps) {
  const { t } = useTranslation(["projects", "common"]);
  const {
    field: { name, onBlur, onChange, ref, value },
    fieldState
  } = useController({ control, name: "path" });
  const [choosing, setChoosing] = React.useState(false);
  const button = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();
  const errorId = `${id}-error`;

  return (
    <Field data-invalid={Boolean(fieldState.error)}>
      <FieldLabel htmlFor={id}>{t("common:folder")}</FieldLabel>
      <div className="flex gap-2">
        <Input
          aria-describedby={fieldState.error ? errorId : undefined}
          className="min-w-0 flex-1"
          id={id}
          invalid={Boolean(fieldState.error)}
          name={name}
          onBlur={onBlur}
          onChange={onChange}
          ref={ref}
          value={value}
        />
        <Button
          aria-label={t("folders.browse")}
          onClick={() => setChoosing(true)}
          ref={button}
          type="button"
          variant="outline"
        >
          {t("folders.pick")}
        </Button>
      </div>
      <FieldError errors={[fieldState.error]} id={errorId} />
      <FolderPickerDialog
        description={t("folders.repositoryHint")}
        mode="repository"
        onChoose={({ label }) => onChange(label)}
        onOpenChange={setChoosing}
        open={choosing}
        ownPath={ownPath}
        returnFocusRef={button}
        title={t("folders.repositoryTitle")}
      />
    </Field>
  );
}
