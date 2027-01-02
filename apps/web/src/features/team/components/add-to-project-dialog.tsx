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
  DialogTrigger
} from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import type { MemberSettings } from "@szumworks/shared/schemas/team";
import { MemberRole } from "@szumworks/shared/types/team";
import { PlusIcon } from "lucide-react";
import * as React from "react";
import { Controller, get, useForm, useFormState, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormSwitchField } from "~/components/ui/form-fields";
import { SaveError } from "~/components/ui/save-error";
import { SelectField } from "~/components/ui/select-field";
import { AddToProjectSchema, type AddToProjectValues } from "../schemas/add-to-project";
import { ScopeField } from "./scope-field";

type AddToProjectProps = {
  agent: Pick<MemberSettings, "name" | "role">;
  /** At least one. */
  projects: Array<Project>;
  /** Projects that have the agent already; it can join them again, for other modules. */
  usedIn: Array<string>;
  /** Rejects when it was refused, and the dialog shows why. */
  onAdd(values: AddToProjectValues): Promise<unknown>;
};

type FormProps = AddToProjectProps & {
  onSaving(saving: boolean): void;
  onAdded(): void;
};

/** Mounted with the dialog, so each opening starts anew. */
function AddToProjectForm({ agent, projects, onAdd, onSaving, onAdded, ...props }: FormProps) {
  const { t } = useTranslation(["team", "common"]);
  /** The agent is in the chosen project a moment before the dialog closes, which is no news by then. */
  const [usedIn] = React.useState(props.usedIn);
  const first = projects.find(({ id }) => !usedIn.includes(id)) ?? projects[0];
  const { control, handleSubmit, setError, setValue } = useForm<AddToProjectValues>({
    defaultValues: { isDefault: false, projectId: first?.id ?? "", scope: { kind: "project" } },
    resolver: zodResolver(AddToProjectSchema)
  });
  const { errors, isSubmitting } = useFormState({ control });
  const projectId = useWatch({ control, name: "projectId" });
  const modules = projects.find(({ id }) => id === projectId)?.modules ?? [];

  async function submit(values: AddToProjectValues): Promise<void> {
    onSaving(true);
    try {
      await onAdd(values);
      onAdded();
    } catch (error) {
      setError("root.server", { message: error instanceof Error ? error.message : String(error) });
    } finally {
      onSaving(false);
    }
  }

  return (
    <form className="flex min-w-0 flex-col gap-6" noValidate onSubmit={(event) => void handleSubmit(submit)(event)}>
      <Controller
        control={control}
        name="projectId"
        render={({ field }) => (
          <SelectField
            label={t("common:project")}
            onValueChange={(value) => {
              field.onChange(value);
              /** The modules belong to the project chosen before. */
              setValue("scope", { kind: "project" }, { shouldValidate: true });
            }}
            options={projects.map(({ id, name }) => ({
              label: usedIn.includes(id) ? t("hasAgent", { name }) : name,
              value: id
            }))}
            value={field.value}
          />
        )}
      />
      {/* A repository of one part has nothing to choose from. */}
      {modules.length > 1 ? (
        <Controller
          control={control}
          name="scope"
          render={({ field }) => (
            <ScopeField
              error={get(errors, "scope.paths.message")}
              modules={modules}
              onChange={field.onChange}
              value={field.value}
            />
          )}
        />
      ) : null}
      {agent.role === MemberRole.DEVELOPER ? (
        <FormSwitchField control={control} errorId={undefined} label={t("defaultDeveloper")} name="isDefault" />
      ) : null}
      <SaveError messages={[errors.root?.server?.message]} title={t("notAdded")} />
      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={isSubmitting} variant="ghost">
            {t("common:cancel")}
          </Button>
        </DialogClose>
        <Button loading={isSubmitting} type="submit">
          {t("addToProject")}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AddToProjectDialog(props: AddToProjectProps) {
  const { t } = useTranslation("team");
  const [isOpen, setOpen] = React.useState(false);
  const [isSaving, setSaving] = React.useState(false);

  return (
    <Dialog onOpenChange={(open) => (isSaving ? undefined : setOpen(open))} open={isOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <PlusIcon />
          {t("addToProject")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("addToProject")}</DialogTitle>
          <DialogDescription>{props.agent.name}</DialogDescription>
        </DialogHeader>
        <AddToProjectForm {...props} onAdded={() => setOpen(false)} onSaving={setSaving} />
      </DialogContent>
    </Dialog>
  );
}
