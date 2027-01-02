import { Button, FieldError } from "@szum-tech/design-system";
import type { Profile } from "@szumworks/shared/schemas/profile";
import type { ProjectInput } from "@szumworks/shared/schemas/project";
import { PlusIcon } from "lucide-react";
import { type Control, useFieldArray, useFormState } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { emptyModule, type ProjectValues } from "../schemas/project-form-values";
import { ModuleFields } from "./module-fields";

type ModuleListFieldsProps = {
  control: Control<ProjectValues, unknown, ProjectInput>;
  profiles: Array<Profile>;
};

export function ModuleListFields({ control, profiles }: ModuleListFieldsProps) {
  const { t } = useTranslation("projects");
  const modules = useFieldArray({ control, name: "modules" });
  const { errors } = useFormState({ control });

  return (
    <div className="flex flex-col gap-4">
      {modules.fields.map((item, index) => (
        <ModuleFields
          control={control}
          index={index}
          key={item.id}
          onRemove={modules.fields.length > 1 ? () => modules.remove(index) : null}
          profiles={profiles}
        />
      ))}
      <FieldError errors={[errors.modules?.root]} />
      <Button
        className="self-start"
        onClick={() => modules.append(emptyModule())}
        startIcon={<PlusIcon />}
        variant="outline"
      >
        {t("form.addModule")}
      </Button>
    </div>
  );
}
