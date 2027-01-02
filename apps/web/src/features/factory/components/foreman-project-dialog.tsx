import { zodResolver } from "@hookform/resolvers/zod";
import { FieldError, FieldLegend, FieldSet } from "@szum-tech/design-system";
import { ROUTINE_INTERVALS, ROUTINE_KINDS } from "@szumworks/shared/constants/routine";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import { LineKind } from "@szumworks/shared/types/project";
import * as React from "react";
import { type Control, useController, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { BuiltInProjectDialog } from "~/components/ui/built-in-project-dialog";
import { FormSwitchField } from "~/components/ui/form-fields";
import { IntervalRow } from "~/components/ui/interval-row";
import { LINE_ORDER } from "~/features/projects";
import type { SaveResult } from "~/utils/save-each";
import { useChangesForm } from "~/utils/use-changes-form";
import {
  ForemanProjectSchema,
  type ForemanProjectValues,
  type ForemanSave,
  toForemanProjectValues
} from "../schemas/foreman-project-values";
import { foremanSaves, withSave } from "../utils/foreman-saves";
import { RoutineMember } from "./routine-member";

type FormControl = Control<ForemanProjectValues, unknown, ForemanProjectValues>;

type WhoProps = {
  control: FormControl;
  routine: Routine;
  label: string;
  members: Array<Member>;
  addingHunter: boolean;
  onAddHunter(): void;
};

function Who({ control, routine, label, members, addingHunter, onAddHunter }: WhoProps) {
  const { onChange, value } = useController({ control, name: `routines.${routine.kind}.memberId` }).field;
  const enabled = useWatch({ control, name: `routines.${routine.kind}.enabled` });

  return (
    <RoutineMember
      disabled={!enabled}
      label={label}
      members={members}
      onAddHunter={onAddHunter}
      onChange={onChange}
      pending={addingHunter}
      routine={{ ...routine, memberId: value }}
    />
  );
}

type ForemanProjectDialogProps = {
  project: Project;
  /** Of this project. */
  routines: Array<Routine>;
  /** Of this project. */
  members: Array<Member>;
  addingHunter: boolean;
  onAddHunter(): void;
  /** Says of each change whether it was saved. */
  onSave(saves: Array<ForemanSave>): Promise<Array<SaveResult<ForemanSave>>>;
  onClose(): void;
};

/** What the foreman does in one project: its lines and its recurring work. */
export function ForemanProjectDialog({
  project,
  routines,
  members,
  addingHunter,
  onAddHunter,
  onSave,
  onClose
}: ForemanProjectDialogProps) {
  const { t } = useTranslation(["factory", "schedule", "tasks"]);
  const linesErrorId = React.useId();
  const { control, errors, onSubmit, saving } = useChangesForm<ForemanProjectValues, ForemanSave>({
    fieldOf: ({ key }) => (key === "lines" ? `lines.${LineKind.MAINTENANCE}` : `routines.${key}.enabled`),
    onSave,
    onSaved: onClose,
    resolver: zodResolver(ForemanProjectSchema),
    savesOf: foremanSaves,
    values: toForemanProjectValues(project, routines),
    withSave
  });
  const linesError = errors?.lines;

  return (
    <BuiltInProjectDialog
      hint={t("projects.dialogHint")}
      onClose={onClose}
      onSubmit={onSubmit}
      project={project}
      saving={saving}
    >
      <FieldSet>
        <FieldLegend>{t("projects.lines")}</FieldLegend>
        <div className="grid gap-4 sm:grid-cols-3">
          {LINE_ORDER.map((line) => (
            <FormSwitchField
              control={control}
              errorId={linesError ? linesErrorId : undefined}
              key={line}
              label={t(`tasks:lines.${line}`)}
              name={`lines.${line}`}
            />
          ))}
        </div>
        <FieldError errors={[linesError]} id={linesErrorId} />
      </FieldSet>
      <FieldSet className="gap-3">
        <FieldLegend>{t("schedule:routinesTitle")}</FieldLegend>
        <ul className="border-border flex flex-col border-t">
          {ROUTINE_KINDS.map((kind) => {
            const routine = routines.find((item) => item.kind === kind);
            if (!routine) return null;
            const label = t(`schedule:routines.${kind}.title`);
            return (
              <IntervalRow
                control={control}
                enabledName={`routines.${kind}.enabled`}
                error={errors?.[kind]}
                intervalLabel={t("schedule:frequencyLabel", { label })}
                intervalName={`routines.${kind}.intervalDays`}
                intervals={ROUTINE_INTERVALS.map((days) => ({ label: t(`schedule:days.${days}`), value: days }))}
                key={kind}
                label={label}
              >
                <Who
                  addingHunter={addingHunter}
                  control={control}
                  label={label}
                  members={members}
                  onAddHunter={onAddHunter}
                  routine={routine}
                />
              </IntervalRow>
            );
          })}
        </ul>
      </FieldSet>
    </BuiltInProjectDialog>
  );
}
