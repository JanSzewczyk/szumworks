import { zodResolver } from "@hookform/resolvers/zod";
import { FieldLegend, FieldSet } from "@szum-tech/design-system";
import { CHECK_INTERVALS, CHECK_KINDS } from "@szumworks/shared/constants/check";
import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import { useTranslation } from "react-i18next";

import { BuiltInProjectDialog } from "~/components/ui/built-in-project-dialog";
import { IntervalRow } from "~/components/ui/interval-row";
import type { SaveResult } from "~/utils/save-each";
import { useChangesForm } from "~/utils/use-changes-form";
import {
  GuardProjectSchema,
  type GuardProjectValues,
  type GuardSave,
  toGuardProjectValues
} from "../schemas/guard-project-values";
import { guardSaves, withSave } from "../utils/guard-saves";

type GuardProjectDialogProps = {
  project: Pick<Project, "id" | "name">;
  /** Of this project. */
  checks: Array<Check>;
  /** Says of each change whether it was saved. */
  onSave(saves: Array<GuardSave>): Promise<Array<SaveResult<GuardSave>>>;
  onClose(): void;
};

/** What the guard checks in one project, and how often. */
export function GuardProjectDialog({ project, checks, onSave, onClose }: GuardProjectDialogProps) {
  const { t } = useTranslation(["guard", "checks", "schedule"]);
  const { control, errors, onSubmit, saving } = useChangesForm<GuardProjectValues, GuardSave>({
    fieldOf: ({ key }) => `checks.${key}.enabled`,
    onSave,
    onSaved: onClose,
    resolver: zodResolver(GuardProjectSchema),
    savesOf: guardSaves,
    values: toGuardProjectValues(checks),
    withSave
  });

  return (
    <BuiltInProjectDialog
      hint={t("dialogHint")}
      onClose={onClose}
      onSubmit={onSubmit}
      project={project}
      saving={saving}
    >
      <FieldSet className="gap-3">
        <FieldLegend>{t("checks")}</FieldLegend>
        <ul className="border-border flex flex-col border-t">
          {CHECK_KINDS.map((kind) => {
            const label = t(`checks:titles.${kind}`);
            return (
              <IntervalRow
                control={control}
                enabledName={`checks.${kind}.enabled`}
                error={errors?.[kind]}
                intervalLabel={t("schedule:frequencyLabel", { label })}
                intervalName={`checks.${kind}.intervalMinutes`}
                intervals={CHECK_INTERVALS.map((minutes) => ({
                  label: t(`schedule:intervals.${minutes}`),
                  value: minutes
                }))}
                key={kind}
                label={label}
              />
            );
          })}
        </ul>
      </FieldSet>
    </BuiltInProjectDialog>
  );
}
