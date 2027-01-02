import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from "@szum-tech/design-system";
import { type Project, type ProjectInput, ProjectInputSchema } from "@szumworks/shared/schemas/project";
import * as React from "react";
import { type Control, Controller, useForm, useFormState } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { SaveError } from "~/components/ui/save-error";
import { type ProjectChange, type ProjectValues, projectResolver, toValues } from "../schemas/project-form-values";
import { withLevels } from "../utils/line-mode";
import { LevelFields } from "./level-fields";
import { ModuleListFields } from "./module-list-fields";
import { RepositoryFields } from "./repository-fields";

const REPOSITORY_KEYS = [
  "name",
  "description",
  "path",
  "mainBranch",
  "prepareCommand",
  "startCommand",
  "startUrl",
  "gateCommands",
  "env"
] as const;

type EditProps = {
  project: Project;
  /** Rejects when saving failed, and the dialog shows why. */
  onSave(change: ProjectChange): Promise<unknown>;
};

type FormProps = EditProps & {
  /** The fields this dialog edits; everything else stays as the project has it. */
  keys: ReadonlyArray<keyof ProjectInput>;
  onSaving(saving: boolean): void;
  onSaved(): void;
  children(control: Control<ProjectValues, unknown, ProjectInput>): React.ReactNode;
};

/** Mounted with the dialog, so each opening starts from the project and nothing reloaded later resets the typing. */
function EditForm({ project, keys, onSave, onSaving, onSaved, children }: FormProps) {
  const { t } = useTranslation("common");
  const { control, handleSubmit, setError, trigger } = useForm<ProjectValues, unknown, ProjectInput>({
    /** The folder is typed and shown from the home folder. */
    defaultValues: { ...toValues(ProjectInputSchema.parse(project)), path: project.pathLabel },
    resolver: projectResolver
  });
  const { errors, isSubmitting } = useFormState({ control });

  async function submit(typed: ProjectInput): Promise<void> {
    /** A folder left as it was keeps its real path, which may be gone by now. */
    const input = typed.path === project.pathLabel ? { ...typed, path: project.path } : typed;
    const edited = Object.fromEntries(keys.map((key) => [key, input[key]]));
    onSaving(true);
    try {
      await onSave((current) => ({ ...current, ...edited }));
      onSaved();
    } catch (error) {
      setError("root.server", { message: error instanceof Error ? error.message : String(error) });
    } finally {
      onSaving(false);
    }
  }

  return (
    <form
      className="flex min-w-0 flex-col gap-4"
      noValidate
      /** An error of the module list is not one field's, so editing a field would leave it there. */
      onChange={() => (errors.modules?.root ? void trigger("modules") : undefined)}
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <div className="-mx-4 flex max-h-[60vh] flex-col gap-4 overflow-y-auto px-4 py-1">{children(control)}</div>
      <SaveError messages={[errors.root?.server?.message]} title={t("notSaved")} />
      <DialogFooter className="sm:justify-between">
        <DialogClose asChild>
          <Button disabled={isSubmitting} variant="ghost">
            {t("cancel")}
          </Button>
        </DialogClose>
        <Button loading={isSubmitting} type="submit">
          {t("saveChanges")}
        </Button>
      </DialogFooter>
    </form>
  );
}

type EditDialogProps = EditProps &
  Pick<FormProps, "children" | "keys"> & {
    triggerLabel: string;
    title: string;
    description: string;
    width: "2xl" | "3xl";
  };

function EditDialog({ triggerLabel, title, description, width, ...form }: EditDialogProps) {
  const { t } = useTranslation("projects");
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  return (
    <Dialog onOpenChange={(next) => (saving ? undefined : setOpen(next))} open={open}>
      <DialogTrigger asChild>
        <Button aria-label={triggerLabel} size="sm" variant="outline">
          {t("config.change")}
        </Button>
      </DialogTrigger>
      {/* A click beside the dialog would drop what was typed. */}
      <DialogContent onInteractOutside={(event) => event.preventDefault()} width={width}>
        <DialogHeader className="border-border -mx-4 border-b px-4 pb-4">
          <DialogTitle className="text-heading-h3">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <EditForm {...form} onSaved={() => setOpen(false)} onSaving={setSaving} />
      </DialogContent>
    </Dialog>
  );
}

export function RepositoryDialog(props: EditProps) {
  const { t } = useTranslation("projects");

  return (
    <EditDialog
      {...props}
      description={t("edit.repositoryHint")}
      keys={REPOSITORY_KEYS}
      title={t("edit.repositoryTitle", { name: props.project.name })}
      triggerLabel={t("edit.repository")}
      width="2xl"
    >
      {(control) => <RepositoryFields control={control} ownPath={props.project.path} />}
    </EditDialog>
  );
}

export function ModulesDialog(props: EditProps) {
  const { t } = useTranslation("projects");

  return (
    <EditDialog
      {...props}
      description={t("edit.modulesHint")}
      keys={["modules"]}
      title={t("edit.modulesTitle", { name: props.project.name })}
      triggerLabel={t("edit.modules")}
      width="3xl"
    >
      {(control) => <ModuleListFields control={control} />}
    </EditDialog>
  );
}

export function LinesDialog(props: EditProps) {
  const { t } = useTranslation("projects");

  return (
    <EditDialog
      {...props}
      description={t("edit.linesHint")}
      keys={["lines"]}
      onSave={(change) =>
        props.onSave((current) => ({ ...current, lines: withLevels(current.lines, change(current).lines) }))
      }
      title={t("edit.linesTitle", { name: props.project.name })}
      triggerLabel={t("edit.lines")}
      width="3xl"
    >
      {(control) => (
        <>
          <Controller
            control={control}
            name="lines"
            render={({ field }) => <LevelFields lines={field.value} onChange={field.onChange} />}
          />
          <p className="text-mute">{t("edit.autonomyElsewhere")}</p>
        </>
      )}
    </EditDialog>
  );
}
