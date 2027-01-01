import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  toast
} from "@szum-tech/design-system";
import { TASK_STATES } from "@szumworks/shared/constants/task";
import type { TaskCard } from "@szumworks/shared/schemas/board";
import type { Improvement } from "@szumworks/shared/schemas/improvement";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task, TaskInput } from "@szumworks/shared/schemas/task";
import type { Member } from "@szumworks/shared/schemas/team";
import { CheckKind } from "@szumworks/shared/types/check";
import { LineKind } from "@szumworks/shared/types/project";
import { TaskKind, TaskState } from "@szumworks/shared/types/task";
import { MemberRole } from "@szumworks/shared/types/team";
import { inputOf } from "@szumworks/shared/utils/task";
import { taskPrompt } from "@szumworks/shared/utils/task-prompt";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { PlayIcon } from "lucide-react";
import * as React from "react";
import { type Control, Controller, useForm, useFormState, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { queries, queryClient, unwrap } from "~/api/queries";
import { ConfirmButton } from "~/components/ui/confirm-button";
import { FormTextAreaField, FormTextField } from "~/components/ui/form-fields";
import { SelectField } from "~/components/ui/select-field";
import { CardSection } from "~/features/board/components/card-section";
import { startRun } from "~/features/runs/api/runs";
import { createTask, removeTask, updateTask } from "../api/tasks";
import { LINE_ORDER, PRIORITY_ORDER } from "../constants/labels";
import { newTask, type TaskFields, taskResolver, toFields, toTaskInput } from "../schemas/task-values";
import { copyPrompt } from "../utils/copy-prompt";
import { slicesOf } from "../utils/slices";
import { SliceScope, SlicesSection } from "./feature-section";
import { ProposalSection } from "./proposal-section";
import { CheckboxRow, KindField, MemberField, ModulesField } from "./task-fields";

function moduleName(project: Project | undefined, path: string): string {
  return project?.modules.find((module) => module.path === path)?.name ?? path;
}

type TaskScopeProps = {
  control: Control<TaskFields, unknown, TaskInput>;
  isFeature: boolean;
  project: Project | undefined;
  /** The task when it is a slice: its scope comes from the plan and is only read. */
  slice: Task | null;
  tasks: Array<Task>;
};

function TaskScope({ control, isFeature, project, slice, tasks }: TaskScopeProps) {
  const { t } = useTranslation("tasks");

  if (slice) {
    const feature = tasks.find((item) => item.id === slice.parentId);
    return (
      <SliceScope
        feature={feature}
        modules={slice.modulePaths.map((path) => moduleName(project, path))}
        slice={slice}
      />
    );
  }
  return (
    <>
      <FormTextAreaField
        control={control}
        description={isFeature ? t("criteriaFeatureHint") : t("criteriaHint")}
        label={t("criteria")}
        name="criteria"
      />
      {project && project.modules.length > 1 ? <ModulesField control={control} modules={project.modules} /> : null}
    </>
  );
}

type TaskActionsProps = {
  canCopy: boolean;
  canSave: boolean;
  canStart: boolean;
  isFeature: boolean;
  isSaving: boolean;
  isStarting: boolean;
  /** The task's open run. */
  runId: string | undefined;
  onCopy(): void;
  onSave(): void;
  onStart(): void;
};

function TaskActions({
  canCopy,
  canSave,
  canStart,
  isFeature,
  isSaving,
  isStarting,
  runId,
  onCopy,
  onSave,
  onStart
}: TaskActionsProps) {
  const { t } = useTranslation(["tasks", "common"]);

  return (
    <SheetFooter>
      <Button disabled={!canSave} loading={isSaving} onClick={onSave}>
        {t("common:save")}
      </Button>
      {runId ? (
        <Button asChild variant="outline">
          <Link params={{ runId }} to="/runs/$runId">
            {t("openRun")}
          </Link>
        </Button>
      ) : null}
      {canStart ? (
        <Button loading={isStarting} onClick={onStart} startIcon={<PlayIcon />} variant="outline">
          {isFeature ? t("prepare") : t("run")}
        </Button>
      ) : null}
      <Button disabled={!canCopy} onClick={onCopy} variant="outline">
        {t("copy")}
      </Button>
    </SheetFooter>
  );
}

type TaskExtrasProps = {
  taskId: string;
  card: TaskCard | undefined;
  onRemoved(): void;
};

/** What only a saved task has: its card on GitHub and its removal. */
function TaskExtras({ taskId, card, onRemoved }: TaskExtrasProps) {
  const { t } = useTranslation("tasks");
  const remove = useMutation({
    mutationFn: () => unwrap(removeTask(taskId)),
    onError: (error) => toast.error(error.message),
    onSuccess() {
      toast.success(t("removed"));
      /** Closed first: reloading while the panel is open would report the task as missing. */
      onRemoved();
      return queryClient.invalidateQueries({ queryKey: queries.tasks().queryKey });
    }
  });

  return (
    <>
      {card ? <CardSection card={card} taskId={taskId} /> : null}
      <ConfirmButton
        description={t("removeHint")}
        label={t("remove")}
        onConfirm={() => remove.mutate()}
        title={t("removeTitle")}
      />
    </>
  );
}

type CopiedTask = {
  /** The form as it is, saved or not. */
  input: TaskInput;
  members: Array<Member>;
  project: Project | undefined;
  task: Task | null;
};

function copyTask({ input, members, project, task }: CopiedTask): void {
  if (!project) return;
  const now = new Date().toISOString();
  const kept = { dependsOn: [], parentId: null, parts: [], position: 0 };
  const draft = { ...kept, ...task, ...input, checkKind: null, createdAt: now, id: "", updatedAt: now };
  const team = members.filter((member) => member.projectId === project.id);
  void copyPrompt(taskPrompt(draft, project, team));
}

type TaskFormProps = {
  task: Task | null;
  /** What the card was proposed on, when the hunter made it. */
  improvement: Improvement | undefined;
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

function TaskForm({ task, improvement, tasks, projects, members, run, projectId, onClose }: TaskFormProps) {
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
  /** Who found it, or what it was split into, belongs to its project and kind. */
  const isFixed = Boolean(task?.checkKind) || slices.length > 0;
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

  return (
    <>
      <div className="flex flex-col gap-4 overflow-y-auto px-4">
        <ProposalSection improvement={improvement} onAnswered={onClose} />
        <Controller
          control={control}
          name="projectId"
          render={({ field }) => (
            <SelectField
              disabled={isFixed || slice !== null}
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
          <KindField
            control={control}
            disabled={isFixed || run !== undefined}
            onChange={(kind) => {
              if (kind === TaskKind.FEATURE) setValue("line", LineKind.FEATURES);
              if (isSubmitted) void trigger("criteria");
            }}
          />
        )}
        <FormTextField control={control} label={t("titleField")} name="title" />
        <FormTextAreaField control={control} label={t("goal")} name="description" />
        <TaskScope control={control} isFeature={isFeature} project={project} slice={slice} tasks={tasks} />
        <SlicesSection slices={slices} />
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
        {developers.length > 0 && !isFeature ? <MemberField control={control} developers={developers} /> : null}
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
        {task ? <TaskExtras card={card} onRemoved={onClose} taskId={task.id} /> : null}
      </div>
      <TaskActions
        canCopy={project !== undefined && input.title.trim() !== ""}
        canSave={project !== undefined}
        canStart={task !== null && !run && values.state === TaskState.READY}
        isFeature={isFeature}
        isSaving={save.isPending}
        isStarting={start.isPending}
        onCopy={() => copyTask({ input, members, project, task })}
        onSave={() => void handleSubmit((next) => save.mutate(next))()}
        onStart={() => void handleSubmit((next) => (task ? start.mutate({ id: task.id, next }) : undefined))()}
        runId={run?.id}
      />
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
