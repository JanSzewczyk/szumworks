import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  FieldDescription,
  FieldGroup
} from "@szum-tech/design-system";
import { MODULE_ROLES } from "@szumworks/shared/constants/team";
import type { ProjectInput, ScanSource } from "@szumworks/shared/schemas/project";
import { ScanField } from "@szumworks/shared/types/project";
import { Trash2Icon } from "lucide-react";
import { type Control, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormTextField } from "~/components/ui/form-fields";

import type { ProjectValues } from "../schemas/project-form-values";
import { sourceOf } from "../utils/scan-source";
import { DependsOnField } from "./depends-on-field";
import { CommandsField } from "./list-fields";
import { SourceText } from "./source-text";

type ModuleFieldsProps = {
  control: Control<ProjectValues, unknown, ProjectInput>;
  index: number;
  /** `null` for the last module: a project needs one. */
  onRemove: (() => void) | null;
};

/** One module's fields, without a frame of their own. */
export function ModuleInputs({
  control,
  index,
  sources = []
}: Omit<ModuleFieldsProps, "onRemove"> & {
  /** Where a scan read the values. */
  sources?: Array<ScanSource>;
}) {
  const { t } = useTranslation(["projects", "common"]);
  const module = useWatch({ control, name: `modules.${index}` });
  const agents = MODULE_ROLES.flatMap((role) => module.agents[role] ?? []);

  function source(field: ScanField, value: string): string | null {
    return sourceOf(sources, field, module.path, value);
  }

  return (
    <FieldGroup>
      <div className="grid gap-4 md:grid-cols-2">
        <FormTextField control={control} label={t("common:name")} name={`modules.${index}.name`} />
        <FormTextField
          control={control}
          description={t("module.pathHint")}
          label={t("common:path")}
          name={`modules.${index}.path`}
        />
        <div className="flex flex-col gap-1">
          <FormTextField control={control} label={t("module.technology")} name={`modules.${index}.technology`} />
          <SourceText>{source(ScanField.TECHNOLOGY, module.technology)}</SourceText>
        </div>
      </div>
      <CommandsField
        control={control}
        description={t("module.gateHint")}
        inputLabel={(number) => t("module.command", { name: module.name || t("module.new"), number })}
        legend={t("module.gate")}
        name={`modules.${index}.gateCommands`}
        sourceOf={(command) => source(ScanField.GATE, command)}
      />
      <DependsOnField control={control} index={index} sourceOf={(path) => source(ScanField.DEPENDS_ON, path)} />
      {agents.length > 0 ? (
        <FieldDescription className="wrap-anywhere">
          {t("module.agents", { names: [...new Set(agents)].join(", ") })}
        </FieldDescription>
      ) : null}
    </FieldGroup>
  );
}

export function ModuleFields({ control, index, onRemove }: ModuleFieldsProps) {
  const { t } = useTranslation("projects");
  const name = useWatch({ control, name: `modules.${index}.name` });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{name || t("module.new")}</CardTitle>
        {onRemove ? (
          <CardAction>
            <Button aria-label={t("module.remove", { name })} onClick={onRemove} size="icon-sm" variant="ghost">
              <Trash2Icon />
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        <ModuleInputs control={control} index={index} />
      </CardContent>
    </Card>
  );
}
