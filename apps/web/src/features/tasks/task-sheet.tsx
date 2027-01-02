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
import { CheckKind } from "@szumworks/shared/check-kind";
import { LineKind, type Project } from "@szumworks/shared/project";
import type { RunSummary } from "@szumworks/shared/run";
import { inputOf, TASK_STATES, type Task, type TaskInput, TaskKind, TaskState } from "@szumworks/shared/task";
import { taskPrompt } from "@szumworks/shared/task-prompt";
import { type Member, MemberRole } from "@szumworks/shared/team";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { PlayIcon } from "lucide-react";
import * as React from "react";
import { Controller, useForm, useFormState, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { queries, queryClient, unwrap } from "~/api/queries";
import { startRun } from "~/api/runs";
import { createTask, removeTask, updateTask } from "~/api/tasks";
import { ConfirmButton } from "~/components/confirm-button";
import { FormTextAreaField, FormTextField } from "~/components/form-fields";
import { SelectField } from "~/components/select-field";

import { CardSection } from "./card-section";
import { copyPrompt } from "./copy-prompt";
import { SliceScope, SlicesSection } from "./feature-section";
import { KIND_ORDER, LINE_ORDER, PRIORITY_ORDER } from "./labels";
import { slicesOf } from "./slices";
import { newTask, type TaskFields, taskResolver, toFields, toTaskInput } from "./task-values";

/** A select cannot hold an empty value. */
const BY_MODULE = "module";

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
  /** All tasks, to find the slices of a feature and the feature of a slice. */
  tasks: Array<Task>;
  projects: Array<Project>;
  members: Array<Member>;
  /** The task's open run. */
  run: RunSummary | undefined;
  /** Preselected for a new task. */
  projectId: string;
  onClose(): void;
};

function TaskForm({ task, tasks, projects, members, run, projectId, onClose }: TaskFormProps) {
  const { t } = useTranslation(["tasks", "common"]);
  const navigate = useNavigate();
  const { control, handleSubmit, reset, setValue, trigger } = useForm<TaskFields, unknown, TaskInput>({
    defaultValues: toFields(task ? inputOf(task) : newTask(projectId)),
    resolver: taskResolver(projects)
  });
  const { isDirty, isSubmitted } = useFormState({ control });
  const values = useWatch({ control }) as TaskFields;
  /** The version the form was filled from. */
  const [seen, setSeen] = React.useState(task?.updatedAt ?? "");
  /** The panel works without it, so a failure only leaves the section out. */
  const { data: card } = useQuery({ ...queries.taskCard(task?.id ?? ""), enabled: Boolean(task) });

  const project = projects.find((item) => item.id === values.projectId);
  const developers = members.filter(
    (member) => member.projectId === values.projectId && member.settings.role === MemberRole.DEVELOPER
  );
  const isFeature = values.kind === TaskKind.FEATURE;
  const slice = task?.kind === TaskKind.SLICE ? task : null;
  const slices = task ? slicesOf(task.id, tasks) : [];
  const security = task?.checkKind === CheckKind.SECURITY;
  /** A public issue cannot be taken back. */
  const published = card?.kind === "issue";
  /** What is copied and judged is the form as it is, saved or not. */
  const input = toTaskInput(values, project);

  const save = useMutation({
    mutationFn: (next: TaskInput) => unwrap(task ? updateTask(task.id, next, seen) : createTask(next)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      toast.success(t("saved"));
      onClose();
      return queryClient.invalidateQueries({ queryKey: queries.tasks().queryKey });
    }
  });

  /** Runs what is on the screen, so unsaved changes are saved first. */
  const start = useMutation({
    async mutationFn({ id, next }: { id: string; next: TaskInput }) {
      if (isDirty) {
        const saved = await unwrap(updateTask(id, next, seen));
        /** The panel stays open when the run is refused, and may be saved again. */
        setSeen(saved.updatedAt);
        reset(toFields(inputOf(saved)));
      }
      return unwrap(startRun(id));
    },
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queries.tasks().queryKey }),
    onSuccess: ({ id }) => navigate({ params: { runId: id }, to: "/runs/$runId" })
  });

  const remove = useMutation({
    mutationFn: (id: string) => unwrap(removeTask(id)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      toast.success(t("removed"));
      /** Closed first: reloading while the panel is open would report the task as missing. */
      onClose();
      return queryClient.invalidateQueries({ queryKey: queries.tasks().queryKey });
    }
  });

  function copy(): void {
    if (!project) return;
    const now = new Date().toISOString();
    const kept = { dependsOn: [], parentId: null, parts: [], position: 0 };
    const draft = { ...kept, ...task, ...input, checkKind: null, createdAt: now, id: "", updatedAt: now };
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
              disabled={Boolean(task?.checkKind) || slice !== null || slices.length > 0}
              label={t("common:project")}
              onValueChange={(value) => {
                field.onChange(value);
                setValue("modulePaths", []);
                setValue("memberId", null);
              }}
              options={projects.map((item) => ({ label: item.name, value: item.id }))}
              value={field.value}
            />
          )}
        />
        {slice ? null : (
          <Controller
            control={control}
            name="kind"
            render={({ field }) => (
              <SelectField
                description={t("kindHint")}
                disabled={Boolean(task?.checkKind) || slices.length > 0 || run !== undefined}
                label={t("kind")}
                onValueChange={(kind) => {
                  field.onChange(kind);
                  if (kind === TaskKind.FEATURE) setValue("line", LineKind.FEATURES);
                  if (isSubmitted) void trigger("criteria");
                }}
                options={KIND_ORDER.map((kind) => ({ label: t(`kinds.${kind}`), value: kind }))}
                value={field.value}
              />
            )}
          />
        )}
        <FormTextField control={control} label={t("titleField")} name="title" />
        <FormTextAreaField control={control} label={t("goal")} name="description" />
        {slice ? (
          <SliceScope
            feature={tasks.find((item) => item.id === slice.parentId)}
            modules={slice.modulePaths.map(
              (path) => project?.modules.find((module) => module.path === path)?.name ?? path
            )}
            slice={slice}
          />
        ) : (
          <FormTextAreaField
            control={control}
            description={isFeature ? t("criteriaFeatureHint") : t("criteriaHint")}
            label={t("criteria")}
            name="criteria"
          />
        )}
        {slices.length > 0 ? <SlicesSection slices={slices} /> : null}
        {project && project.modules.length > 1 && !slice ? (
          <Controller
            control={control}
            name="modulePaths"
            render={({ field }) => (
              <fieldset className="flex flex-col gap-2">
                <legend className="text-body-sm mb-2">{t("modulesLegend")}</legend>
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
              label={t("state")}
              onValueChange={(state) => {
                field.onChange(state);
                /** Whether criteria are needed depends on the state. */
                if (isSubmitted) void trigger("criteria");
              }}
              options={TASK_STATES.map((state) => ({ label: t(`states.${state}`), value: state }))}
              value={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="priority"
          render={({ field }) => (
            <SelectField
              label={t("priority")}
              onValueChange={field.onChange}
              options={PRIORITY_ORDER.map((priority) => ({ label: t(`priorities.${priority}`), value: priority }))}
              value={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="line"
          render={({ field }) => (
            <SelectField
              label={t("line")}
              onValueChange={field.onChange}
              options={LINE_ORDER.map((line) => ({ label: t(`lines.${line}`), value: line }))}
              value={field.value}
            />
          )}
        />
        {developers.length > 0 && !isFeature ? (
          <Controller
            control={control}
            name="memberId"
            render={({ field }) => (
              <SelectField
                label={t("member")}
                onValueChange={(value) => field.onChange(value === BY_MODULE ? null : value)}
                options={[
                  { label: t("memberByModule"), value: BY_MODULE },
                  ...developers.map(({ enabled, id, settings: { name } }) => ({
                    label: enabled ? name : t("memberOff", { name }),
                    value: id
                  }))
                ]}
                value={field.value ?? BY_MODULE}
              />
            )}
          />
        ) : null}
        <Controller
          control={control}
          name="localOnly"
          render={({ field }) => (
            <CheckboxRow
              checked={security || field.value}
              disabled={security || published}
              label={t("localOnly")}
              onCheckedChange={field.onChange}
            />
          )}
        />
        {task && card ? <CardSection card={card} taskId={task.id} /> : null}
        {task ? (
          <ConfirmButton
            description={t("removeHint")}
            label={t("remove")}
            onConfirm={() => remove.mutate(task.id)}
            title={t("removeTitle")}
          />
        ) : null}
      </div>
      <SheetFooter>
        <Button
          disabled={!project}
          loading={save.isPending}
          onClick={() => void handleSubmit((next) => save.mutate(next))()}
        >
          {t("common:save")}
        </Button>
        {run ? (
          <Button asChild variant="outline">
            <Link params={{ runId: run.id }} to="/runs/$runId">
              {t("openRun")}
            </Link>
          </Button>
        ) : null}
        {task && !run && values.state === TaskState.READY ? (
          <Button
            loading={start.isPending}
            onClick={() => void handleSubmit((next) => start.mutate({ id: task.id, next }))()}
            startIcon={<PlayIcon />}
            variant="outline"
          >
            {isFeature ? t("prepare") : t("run")}
          </Button>
        ) : null}
        <Button disabled={!project || input.title.trim() === ""} onClick={copy} variant="outline">
          {t("copy")}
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
  const { t } = useTranslation("tasks");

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
          <SheetTitle>{task ? t("one") : t("new")}</SheetTitle>
          <SheetDescription>{t("sheetHint")}</SheetDescription>
        </SheetHeader>
        {task === undefined ? null : <TaskForm key={task?.id ?? "new"} onClose={onClose} task={task} {...props} />}
      </SheetContent>
    </Sheet>
  );
}
