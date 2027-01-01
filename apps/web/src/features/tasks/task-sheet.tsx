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
  criteriaFrom,
  type Member,
  missingCriteria,
  type Project,
  TASK_STATES,
  type Task,
  type TaskCard,
  type TaskInput,
  taskPrompt
} from "@szumworks/shared";
import { useRouter } from "@tanstack/react-router";
import * as React from "react";

import { getTaskCard } from "~/api/board.ts";
import { createTask, removeTask, updateTask } from "~/api/tasks.ts";
import { ConfirmButton } from "~/components/confirm-button.tsx";
import { SelectField } from "~/components/select-field.tsx";
import { TextAreaField, TextField } from "~/components/text-fields.tsx";
import { ui } from "~/i18n/index.ts";

import { CardSection } from "./card-section.tsx";
import { copyPrompt } from "./copy-prompt.ts";
import { LINE_ORDER, PRIORITY_ORDER } from "./labels.ts";
import { asInput, knownModules, newTask } from "./task-values.ts";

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
  const router = useRouter();
  const [values, setValues] = React.useState<TaskInput>(() => (task ? asInput(task) : newTask(projectId)));
  const [criteria, setCriteria] = React.useState(() => values.criteria.join("\n"));
  const [saving, setSaving] = React.useState(false);
  /** The version the form was filled from. */
  const [seen] = React.useState(task?.updatedAt ?? "");
  const [card, setCard] = React.useState<TaskCard | null>(null);
  const taskId = task?.id;

  React.useEffect(() => {
    if (!taskId) return;
    const controller = new AbortController();
    async function load(id: string): Promise<void> {
      const [error, data] = await getTaskCard(id, controller.signal);
      /** The panel works without it, so a failure only leaves the section out. */
      if (!error) setCard(data);
    }
    void load(taskId);
    return () => controller.abort();
  }, [taskId]);

  const text = ui().tasks;
  const project = projects.find((item) => item.id === values.projectId);
  const security = task?.checkKind === CheckKind.SECURITY;
  /** A public issue cannot be taken back. */
  const published = card?.kind === "issue";
  const input: TaskInput = {
    ...values,
    criteria: criteriaFrom(criteria),
    modulePaths: knownModules(values.modulePaths, project)
  };

  function change(patch: Partial<TaskInput>): void {
    setValues((current) => ({ ...current, ...patch }));
  }

  async function finish(error: Error | null, message: string): Promise<void> {
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(message);
    await router.invalidate();
    onClose();
  }

  async function save(): Promise<void> {
    setSaving(true);
    const [error] = task ? await updateTask(task.id, input, seen) : await createTask(input);
    setSaving(false);
    await finish(error, text.saved);
  }

  async function remove(id: string): Promise<void> {
    const [error] = await removeTask(id);
    await finish(error, text.removed);
  }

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
        <SelectField
          disabled={Boolean(task?.checkKind)}
          label={ui().common.project}
          onValueChange={(value) => change({ modulePaths: [], projectId: value })}
          options={projects.map((item) => ({ label: item.name, value: item.id }))}
          value={values.projectId}
        />
        <TextField label={text.titleField} onValueChange={(title) => change({ title })} value={values.title} />
        <TextAreaField
          label={text.goal}
          onValueChange={(description) => change({ description })}
          value={values.description}
        />
        <TextAreaField
          description={text.criteriaHint}
          label={text.criteria}
          onValueChange={setCriteria}
          value={criteria}
        />
        {project && project.modules.length > 1 ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-body-sm mb-2">{text.modulesLegend}</legend>
            {project.modules.map((module) => (
              <CheckboxRow
                checked={values.modulePaths.includes(module.path)}
                key={module.path}
                label={module.name}
                onCheckedChange={(checked) =>
                  change({
                    modulePaths: checked
                      ? [...values.modulePaths, module.path]
                      : values.modulePaths.filter((path) => path !== module.path)
                  })
                }
              />
            ))}
          </fieldset>
        ) : null}
        <SelectField
          label={text.state}
          onValueChange={(state) => change({ state: state as TaskInput["state"] })}
          options={TASK_STATES.map((state) => ({ label: text.states[state], value: state }))}
          value={values.state}
        />
        <SelectField
          label={text.priority}
          onValueChange={(priority) => change({ priority: priority as TaskInput["priority"] })}
          options={PRIORITY_ORDER.map((priority) => ({ label: text.priorities[priority], value: priority }))}
          value={values.priority}
        />
        <SelectField
          label={text.line}
          onValueChange={(line) => change({ line: line as TaskInput["line"] })}
          options={LINE_ORDER.map((line) => ({ label: text.lines[line], value: line }))}
          value={values.line}
        />
        <CheckboxRow
          checked={security || values.localOnly}
          disabled={security || published}
          label={text.localOnly}
          onCheckedChange={(localOnly) => change({ localOnly })}
        />
        {missingCriteria(input) ? <p className="text-body-sm text-error">{text.criteriaMissing}</p> : null}
        {task && card ? <CardSection card={card} onPublished={setCard} taskId={task.id} /> : null}
        {task ? (
          <ConfirmButton
            description={text.removeHint}
            label={text.remove}
            onConfirm={() => void remove(task.id)}
            title={text.removeTitle}
          />
        ) : null}
      </div>
      <SheetFooter>
        <Button
          disabled={missingCriteria(input) || input.title.trim() === "" || !project}
          loading={saving}
          onClick={() => void save()}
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
