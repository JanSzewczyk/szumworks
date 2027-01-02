import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  Select,
  SelectContent,
  SelectItem,
  Switch
} from "@szum-tech/design-system";
import { ROUTINE_INTERVALS, ROUTINE_KINDS } from "@szumworks/shared/constants/routine";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import { LineKind } from "@szumworks/shared/types/project";
import * as React from "react";
import { type Control, Controller, useForm, useFormState, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { LINE_ORDER } from "~/features/projects";
import type { ForemanSaveResult } from "../mutations/use-save-foreman-project";
import {
  ForemanProjectSchema,
  type ForemanProjectValues,
  type ForemanSave,
  toForemanProjectValues
} from "../schemas/foreman-project-values";
import { foremanSaves, withSave } from "../utils/foreman-saves";
import { RoutineMember } from "./routine-member";

type FormControl = Control<ForemanProjectValues, unknown, ForemanProjectValues>;

type RoutineRowProps = {
  control: FormControl;
  routine: Routine;
  members: Array<Member>;
  addingHunter: boolean;
  onAddHunter(): void;
};

function RoutineRow({ control, routine, members, addingHunter, onAddHunter }: RoutineRowProps) {
  const { t } = useTranslation("schedule");
  const id = React.useId();
  const { kind } = routine;
  const enabled = useWatch({ control, name: `routines.${kind}.enabled` });
  const { errors } = useFormState({ control });
  const error = errors.root?.[kind];
  const label = t(`routines.${kind}.title`);

  return (
    <li className="border-border grid grid-cols-2 items-center gap-x-4 gap-y-3 border-b py-3 sm:grid-cols-[minmax(0,1fr)_10rem_13rem] sm:py-2">
      <Controller
        control={control}
        name={`routines.${kind}.enabled`}
        render={({ field: { onChange, ref, value } }) => (
          <Field className="max-sm:col-span-2" data-invalid={Boolean(error)} orientation="horizontal">
            <Switch
              aria-describedby={error ? `${id}-error` : undefined}
              aria-invalid={Boolean(error)}
              checked={value}
              id={id}
              onCheckedChange={onChange}
              ref={ref}
            />
            <FieldLabel htmlFor={id}>{label}</FieldLabel>
          </Field>
        )}
      />
      <Controller
        control={control}
        name={`routines.${kind}.intervalDays`}
        render={({ field: { onChange, value } }) => (
          <Select
            aria-label={t("frequencyLabel", { label })}
            className="w-full"
            disabled={!enabled}
            onValueChange={(days) => onChange(Number(days))}
            value={String(value)}
          >
            <SelectContent>
              {ROUTINE_INTERVALS.map((days) => (
                <SelectItem key={days} value={String(days)}>
                  {t(`days.${days}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
      <Controller
        control={control}
        name={`routines.${kind}.memberId`}
        render={({ field: { onChange, value } }) => (
          <RoutineMember
            disabled={!enabled}
            label={label}
            members={members}
            onAddHunter={onAddHunter}
            onChange={onChange}
            pending={addingHunter}
            routine={{ ...routine, memberId: value }}
          />
        )}
      />
      <FieldError className="col-span-full" errors={[error]} id={`${id}-error`} />
    </li>
  );
}

type FormProps = Pick<ForemanProjectDialogProps, "addingHunter" | "members" | "onAddHunter" | "onClose" | "onSave"> & {
  project: Project;
  routines: Array<Routine>;
  onSaving(saving: boolean): void;
};

/** The page reloads the project while the dialog is open; what is chosen here stays until it is saved. */
function ForemanProjectForm({
  project,
  routines,
  members,
  addingHunter,
  onAddHunter,
  onClose,
  onSave,
  onSaving
}: FormProps) {
  const { t } = useTranslation(["factory", "common", "schedule", "tasks"]);
  const id = React.useId();
  const { control, handleSubmit, setError, setFocus } = useForm<ForemanProjectValues, unknown, ForemanProjectValues>({
    defaultValues: toForemanProjectValues(project, routines),
    resolver: zodResolver(ForemanProjectSchema)
  });
  const { errors, isSubmitting } = useFormState({ control });
  /** What the server has of what this form edits. */
  const saved = React.useRef(toForemanProjectValues(project, routines));
  const linesError = errors.root?.lines;

  async function submit(typed: ForemanProjectValues): Promise<void> {
    const saves = foremanSaves(saved.current, typed);
    if (saves.length === 0) return onClose();

    onSaving(true);
    const results = await onSave(saves).finally(() => onSaving(false));
    for (const { error, save } of results) {
      if (error === null) saved.current = withSave(saved.current, save);
      else setError(`root.${save.key}`, { message: error });
    }
    const failed = results.find(({ error }) => error !== null)?.save.key;
    if (failed === undefined) return onClose();
    setFocus(failed === "lines" ? `lines.${LineKind.MAINTENANCE}` : `routines.${failed}.enabled`);
  }

  return (
    <form className="flex min-w-0 flex-col gap-4" noValidate onSubmit={(event) => void handleSubmit(submit)(event)}>
      <div className="-mx-4 flex max-h-[60vh] flex-col gap-6 overflow-y-auto px-4 py-1">
        <FieldSet>
          <FieldLegend>{t("projects.lines")}</FieldLegend>
          <div className="grid gap-4 sm:grid-cols-3">
            {LINE_ORDER.map((line) => (
              <Controller
                control={control}
                key={line}
                name={`lines.${line}`}
                render={({ field: { onChange, ref, value } }) => (
                  <Field data-invalid={Boolean(linesError)} orientation="horizontal">
                    <Switch
                      aria-describedby={linesError ? `${id}-lines-error` : undefined}
                      aria-invalid={Boolean(linesError)}
                      checked={value}
                      id={`${id}-${line}`}
                      onCheckedChange={onChange}
                      ref={ref}
                    />
                    <FieldLabel htmlFor={`${id}-${line}`}>{t(`tasks:lines.${line}`)}</FieldLabel>
                  </Field>
                )}
              />
            ))}
          </div>
          <FieldError errors={[linesError]} id={`${id}-lines-error`} />
        </FieldSet>
        <FieldSet className="gap-3">
          <FieldLegend>{t("schedule:routinesTitle")}</FieldLegend>
          <ul className="border-border flex flex-col border-t">
            {ROUTINE_KINDS.map((kind) => {
              const routine = routines.find((item) => item.kind === kind);
              return routine ? (
                <RoutineRow
                  addingHunter={addingHunter}
                  control={control}
                  key={kind}
                  members={members}
                  onAddHunter={onAddHunter}
                  routine={routine}
                />
              ) : null;
            })}
          </ul>
        </FieldSet>
      </div>
      <DialogFooter className="sm:justify-between">
        <DialogClose asChild>
          <Button disabled={isSubmitting} variant="ghost">
            {t("common:cancel")}
          </Button>
        </DialogClose>
        <Button loading={isSubmitting} type="submit">
          {t("common:saveChanges")}
        </Button>
      </DialogFooter>
    </form>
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
  onSave(saves: Array<ForemanSave>): Promise<Array<ForemanSaveResult>>;
  onClose(): void;
  /** Puts focus back on what stands for the project on the page. */
  onClosed(): void;
};

/** What the foreman does in one project. Open as long as it is rendered: the address says so. */
export function ForemanProjectDialog({ onClosed, ...form }: ForemanProjectDialogProps) {
  const { t } = useTranslation("factory");
  const [saving, setSaving] = React.useState(false);

  return (
    <Dialog onOpenChange={(open) => (open || saving ? undefined : form.onClose())} open>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
        /** A click beside the dialog would drop what was chosen. */
        onInteractOutside={(event) => event.preventDefault()}
        width="3xl"
      >
        <DialogHeader className="border-border -mx-4 border-b px-4 pb-4">
          <DialogTitle className="text-heading-h3">{form.project.name}</DialogTitle>
          <DialogDescription>{t("projects.dialogHint")}</DialogDescription>
        </DialogHeader>
        <ForemanProjectForm {...form} onSaving={setSaving} />
      </DialogContent>
    </Dialog>
  );
}
