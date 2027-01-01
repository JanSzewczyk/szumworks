import {
  Button,
  Checkbox,
  Field,
  FieldLabel,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  toast
} from "@szum-tech/design-system";
import {
  CheckKind,
  type Member,
  type Project,
  TASK_STATES,
  type Task,
  type TaskInput,
  taskPrompt
} from "@szumworks/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import * as React from "react";
import { Controller, useForm, useFormState, useWatch } from "react-hook-form";

import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { createTask, removeTask, updateTask } from "~/api/tasks.ts";
import { ConfirmButton } from "~/components/confirm-button.tsx";
import { FormTextAreaField, FormTextField } from "~/components/form-fields.tsx";
import { SelectField } from "~/components/select-field.tsx";
import { ui } from "~/i18n/index.ts";

import { CardSection } from "./card-section.tsx";
import { copyPrompt } from "./copy-prompt.ts";
import { LINE_ORDER, PRIORITY_ORDER } from "./labels.ts";
import { asInput, newTask, type TaskFields, taskResolver, toFields, toTaskInput } from "./task-values.ts";

type CheckboxRowProps = {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onCheckedChange(checked: boolean): void;
};

function CheckboxRow({ label, checked, disabled = false, onCheckedChange }: CheckboxRowProps) {
  const id = React.useId();

  return (
    <Field orientation="horizontal">
      <Checkbox checked={checked} disabled={disabled} id={id} onCheckedChange={(v) => onCheckedChange(v === true)} />
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
    </Field>
  );
}

type TaskFormProps = {
  task: Task | null;
  projects: Array<Project>;
  members: Array<Member>;
  /** Preselected for a new task. */
  projectId: string;
  onClose(): void;
};

function TaskForm({ task, projects, members, projectId, onClose }: TaskFormProps) {
  const { control, handleSubmit, setValue, trigger } = useForm<TaskFields, unknown, TaskInput>({
    defaultValues: toFields(task ? asInput(task) : newTask(projectId)),
    resolver: taskResolver(projects)
  });
  const { isSubmitted } = useFormState({ control });
  const values = useWatch({ control }) as TaskFields;
  /** The version the form was filled from. */
  const [seen] = React.useState(task?.updatedAt ?? "");
  /** The panel works without it, so a failure only leaves the section out. */
  const { data: card } = useQuery({ ...queries.taskCard(task?.id ?? ""), enabled: Boolean(task) });

  const text = ui().tasks;
  const project = projects.find((item) => item.id === values.projectId);
  const security = task?.checkKind === CheckKind.SECURITY;
  /** A public issue cannot be taken back. */
  const published = card?.kind === "issue";
  /** What is copied and judged is the form as it is, saved or not. */
  const input = toTaskInput(values, project);

  const save = useMutation({
    mutationFn: (next: TaskInput) => unwrap(task ? updateTask(task.id, next, seen) : createTask(next)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      toast.success(text.saved);
      onClose();
      return queryClient.invalidateQueries({ queryKey: queries.tasks().queryKey });
    }
  });

  const remove = useMutation({
    mutationFn: (id: string) => unwrap(removeTask(id)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      toast.success(text.removed);
      /** Closed first: reloading while the panel is open would report the task as missing. */
      onClose();
      return queryClient.invalidateQueries({ queryKey: queries.tasks().queryKey });
    }
  });

  function copy(): void {
    if (!project) return;
    const now = new Date().toISOString();
    const draft = { ...input, checkKind: null, createdAt: now, id: "", updatedAt: now };
    void copyPrompt(
      taskPrompt(
        draft,
        project,
        members.filter((member) => member.projectId === project.id)
      )
    );
  }

  return (
    <>
      <div className="flex flex-col gap-4 overflow-y-auto px-4">
        <Controller
          control={control}
          name="projectId"
          render={({ field }) => (
            <SelectField
              disabled={Boolean(task?.checkKind)}
              label={ui().common.project}
              onValueChange={(value) => {
                field.onChange(value);
                setValue("modulePaths", []);
              }}
              options={projects.map((item) => ({ label: item.name, value: item.id }))}
              value={field.value}
            />
          )}
        />
        <FormTextField control={control} label={text.titleField} name="title" />
        <FormTextAreaField control={control} label={text.goal} name="description" />
        <FormTextAreaField control={control} description={text.criteriaHint} label={text.criteria} name="criteria" />
        {project && project.modules.length > 1 ? (
          <Controller
            control={control}
            name="modulePaths"
            render={({ field }) => (
              <fieldset className="flex flex-col gap-2">
                <legend className="text-body-sm mb-2">{text.modulesLegend}</legend>
                {project.modules.map((module) => (
                  <CheckboxRow
                    checked={field.value.includes(module.path)}
                    key={module.path}
                    label={module.name}
                    onCheckedChange={(checked) =>
                      field.onChange(
                        checked ? [...field.value, module.path] : field.value.filter((path) => path !== module.path)
                      )
                    }
                  />
                ))}
              </fieldset>
            )}
          />
        ) : null}
        <Controller
          control={control}
          name="state"
          render={({ field }) => (
            <SelectField
              label={text.state}
              onValueChange={(state) => {
                field.onChange(state);
                /** Whether criteria are needed depends on the state. */
                if (isSubmitted) void trigger("criteria");
              }}
              options={TASK_STATES.map((state) => ({ label: text.states[state], value: state }))}
              value={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="priority"
          render={({ field }) => (
            <SelectField
              label={text.priority}
              onValueChange={field.onChange}
              options={PRIORITY_ORDER.map((priority) => ({ label: text.priorities[priority], value: priority }))}
              value={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="line"
          render={({ field }) => (
            <SelectField
              label={text.line}
              onValueChange={field.onChange}
              options={LINE_ORDER.map((line) => ({ label: text.lines[line], value: line }))}
              value={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="localOnly"
          render={({ field }) => (
            <CheckboxRow
              checked={security || field.value}
              disabled={security || published}
              label={text.localOnly}
              onCheckedChange={field.onChange}
            />
          )}
        />
        {task && card ? <CardSection card={card} taskId={task.id} /> : null}
        {task ? (
          <ConfirmButton
            description={text.removeHint}
            label={text.remove}
            onConfirm={() => remove.mutate(task.id)}
            title={text.removeTitle}
          />
        ) : null}
      </div>
      <SheetFooter>
        <Button
          disabled={!project}
          loading={save.isPending}
          onClick={() => void handleSubmit((next) => save.mutate(next))()}
        >
          {ui().common.save}
        </Button>
        <Button disabled={!project || input.title.trim() === ""} onClick={copy} variant="outline">
          {text.copy}
        </Button>
      </SheetFooter>
    </>
  );
}

type TaskSheetProps = Omit<TaskFormProps, "task" | "onClose"> & {
  /** `undefined` is closed, `null` a new task. */
  task: Task | null | undefined;
  onClose(): void;
  /** Puts focus back on what stands for the task on the page. */
  onClosed(): void;
};

export function TaskSheet({ task, onClose, onClosed, ...props }: TaskSheetProps) {
  const text = ui().tasks;

  return (
    <Sheet onOpenChange={(open) => (open ? undefined : onClose())} open={task !== undefined}>
      <SheetContent
        className="data-[side=right]:sm:max-w-xl"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <SheetHeader>
          <SheetTitle>{task ? text.one : text.new}</SheetTitle>
          <SheetDescription>{text.sheetHint}</SheetDescription>
        </SheetHeader>
        {task === undefined ? null : <TaskForm key={task?.id ?? "new"} onClose={onClose} task={task} {...props} />}
      </SheetContent>
    </Sheet>
  );
}
