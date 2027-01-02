import { FieldGroup } from "@szum-tech/design-system";
import type { ProjectInput } from "@szumworks/shared/schemas/project";
import type { Control } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormTextAreaField, FormTextField } from "~/components/ui/form-fields";
import type { ProjectValues } from "../schemas/project-form-values";
import { FolderField } from "./folder-field";
import { VariablesField } from "./list-fields";

/** Where the code comes from and how a copy of it is prepared for work. */
type RepositoryFieldsProps = {
  control: Control<ProjectValues, unknown, ProjectInput>;
  /** The folder the project has now. */
  ownPath: string;
};

export function RepositoryFields({ control, ownPath }: RepositoryFieldsProps) {
  const { t } = useTranslation(["projects", "common"]);

  return (
    <FieldGroup>
      <FormTextField control={control} label={t("form.name")} name="name" />
      <FormTextAreaField
        control={control}
        description={t("form.descriptionHint")}
        label={t("form.description")}
        name="description"
        placeholder={t("form.descriptionPlaceholder")}
      />
      <FolderField control={control} ownPath={ownPath} />
      <FormTextField
        control={control}
        description={t("form.mainBranchHint")}
        label={t("form.mainBranch")}
        name="mainBranch"
      />
      <FormTextField
        control={control}
        description={t("form.prepareHint")}
        label={t("form.prepare")}
        name="prepareCommand"
      />
      <FormTextField control={control} description={t("form.startHint")} label={t("form.start")} name="startCommand" />
      <FormTextField
        control={control}
        description={t("form.startUrlHint")}
        label={t("form.startUrl")}
        name="startUrl"
      />
      <FormTextAreaField
        control={control}
        description={t("form.gateHint")}
        label={t("form.gate")}
        name="gateCommands"
      />
      <VariablesField control={control} />
    </FieldGroup>
  );
}
