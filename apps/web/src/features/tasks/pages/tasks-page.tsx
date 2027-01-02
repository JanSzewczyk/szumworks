import {
  Alert,
  AlertTitle,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from "@szum-tech/design-system";
import { TASK_STATES } from "@szumworks/shared/constants/task";
import type { Improvement } from "@szumworks/shared/schemas/improvement";
import type { Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import type { Member } from "@szumworks/shared/schemas/team";
import { ImprovementState } from "@szumworks/shared/types/improvement";
import { TaskKind } from "@szumworks/shared/types/task";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import { taskPrompt } from "@szumworks/shared/utils/task-prompt";
import { Link } from "@tanstack/react-router";
import { CircleAlertIcon, CopyIcon, PlusIcon, SearchXIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { SelectField } from "~/components/ui/select-field";
import { useImprovements } from "~/features/autonomy";
import { BoardBar, useBoard } from "~/features/board";
import { FirstProject, useProjects } from "~/features/projects";
import { useRuns } from "~/features/runs";
import { useTeams } from "~/features/team";
import { live, REFRESH_MS } from "~/lib/query-client";
import { PriorityIcon } from "../components/priority-icon";
import { ProposalActions } from "../components/proposal-section";
import { TaskSheet } from "../components/task-sheet";
import { LINE_ORDER, PRIORITY_ORDER } from "../constants/labels";
import { useTasks } from "../queries/use-tasks";
import { ALL, matches, NO_FILTERS, type TaskFilters } from "../schemas/task-values";
import { copyPrompt } from "../utils/copy-prompt";
import { doneCount, slicesOf } from "../utils/slices";

type TaskCardProps = {
  task: Task;
  project: Project;
  members: Array<Member>;
  run: RunSummary | undefined;
  /** What the task is of a feature, or what it was split into. */
  family: string | null;
  /** The proposal behind the card, while it waits for an answer. */
  proposal: Improvement | undefined;
  onOpen(): void;
};

function TaskCard({ task, family, proposal, project, members, run, onOpen }: TaskCardProps) {
  const { t } = useTranslation(["tasks", "runs"]);

  return (
    <Card>
      <CardHeader>
        <Button
          className="text-primary-text h-auto min-w-0 justify-start px-0 text-left wrap-anywhere whitespace-normal"
          data-task={task.id}
          onClick={onOpen}
          variant="link"
        >
          {task.title}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <span className="text-mute">{project.name}</span>
        {family ? <span className="text-body-sm wrap-anywhere">{family}</span> : null}
        <span className="flex flex-wrap items-center gap-2">
          <PriorityIcon priority={task.priority} />
          <Badge variant="outline">{t(`lines.${task.line}`)}</Badge>
          {task.kind === TaskKind.TASK ? null : <Badge variant="secondary">{t(`kinds.${task.kind}`)}</Badge>}
          {task.checkKind ? <Badge variant="secondary">{t("guard")}</Badge> : null}
          {task.localOnly ? <Badge variant="secondary">{t("local")}</Badge> : null}
        </span>
        {run ? (
          <Button
            asChild
            className="text-primary-text h-auto self-start px-0 whitespace-normal"
            size="sm"
            variant="link"
          >
            <Link params={{ runId: run.id }} to="/runs/$runId">
              {t("runState", { state: t(`runs:status.${run.status}`) })}
            </Link>
          </Button>
        ) : null}
        {proposal ? <ProposalActions improvement={proposal} /> : null}
        <Button
          className="self-start"
          onClick={() => void copyPrompt(taskPrompt(task, project, members))}
          size="sm"
          variant="ghost"
        >
          <CopyIcon />
          {t("copy")}
        </Button>
      </CardContent>
    </Card>
  );
}

type TasksPageProps = {
  /** "new", an id of a task, or nothing when the panel is closed. */
  openId: string | undefined;
  onOpenChange(openId: string | undefined): void;
  /** The project the board is narrowed to, from the address. */
  projectId: string | undefined;
  onProjectChange(projectId: string | undefined): void;
};

export function TasksPage({ openId, onOpenChange, projectId, onProjectChange }: TasksPageProps) {
  const { t } = useTranslation(["tasks", "common"]);
  /** Paused while the panel is open: a task removed elsewhere would close it and drop the unsaved text. */
  function isOpen(list: Array<Task>): boolean {
    return openId === "new" || list.some((task) => task.id === openId);
  }
  const tasks = useTasks(isOpen);
  const runs = useRuns();
  const refreshing = live(isOpen(tasks) ? null : REFRESH_MS);
  const projects = useProjects(refreshing);
  const board = useBoard(refreshing);
  const improvements = useImprovements(refreshing);
  const members = useTeams(projects, refreshing);
  const [filters, setFilters] = React.useState<TaskFilters>(NO_FILTERS);
  /** Kept after the panel closes, to know where focus goes back to. */
  const opener = React.useRef("new");

  /** A project that is gone narrows nothing. */
  const project = projects.find((item) => item.id === projectId);
  /** The chosen module counts only for a project that has it: the address can change under the page. */
  const modulePath = project?.modules.some((module) => module.path === filters.modulePath) ? filters.modulePath : ALL;
  const applied: TaskFilters = { ...filters, modulePath, projectId: project?.id ?? ALL };
  const shown = tasks.filter((task) => matches(task, applied));
  const open = openId === "new" ? null : tasks.find((task) => task.id === openId);
  const missing = openId !== undefined && open === undefined;

  React.useEffect(() => {
    if (openId) opener.current = openId;
  }, [openId]);

  /** The card is looked up by id: a saved task may have moved to another column. */
  function returnFocus(): void {
    function find(id: string): HTMLElement | null {
      return document.querySelector<HTMLElement>(`[data-task="${CSS.escape(id)}"]`);
    }
    (find(opener.current) ?? find("new"))?.focus();
  }

  /** One line on a card: which slice of what, or how many slices are merged. */
  function familyOf(task: Task): string | null {
    if (task.kind === TaskKind.SLICE) {
      const feature = tasks.find((item) => item.id === task.parentId);
      return feature ? t("sliceOf", { position: task.position, title: feature.title }) : null;
    }
    const slices = slicesOf(task.id, tasks);
    return slices.length > 0 ? t("slices.done", { count: slices.length, done: doneCount(slices) }) : null;
  }

  function filter(patch: Partial<TaskFilters>): void {
    setFilters((current) => ({ ...current, ...patch }));
  }

  if (projects.length === 0) {
    return (
      <>
        <h1 className="text-heading-h1">{t("title")}</h1>
        <FirstProject hint={t("needsProject")} title={t("common:noProjects")} />
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-heading-h1">{t("title")}</h1>
        <Button data-task="new" onClick={() => onOpenChange("new")}>
          <PlusIcon />
          {t("add")}
        </Button>
      </div>

      <BoardBar board={board} />

      {missing ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("missing")}</AlertTitle>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField
          label={t("common:project")}
          onValueChange={(value) => {
            filter({ modulePath: ALL });
            onProjectChange(value === ALL ? undefined : value);
          }}
          options={[
            { label: t("common:all"), value: ALL },
            ...projects.map((item) => ({ label: item.name, value: item.id }))
          ]}
          value={applied.projectId}
        />
        <SelectField
          label={t("common:module")}
          onValueChange={(modulePath) => filter({ modulePath })}
          options={[
            { label: t("common:all"), value: ALL },
            ...(project?.modules.map((module) => ({ label: module.name, value: module.path })) ?? [])
          ]}
          value={applied.modulePath}
        />
        <SelectField
          label={t("line")}
          onValueChange={(line) => filter({ line })}
          options={[
            { label: t("common:all"), value: ALL },
            ...LINE_ORDER.map((line) => ({ label: t(`lines.${line}`), value: line }))
          ]}
          value={filters.line}
        />
        <SelectField
          label={t("priority")}
          onValueChange={(priority) => filter({ priority })}
          options={[
            { label: t("common:all"), value: ALL },
            ...PRIORITY_ORDER.map((priority) => ({ label: t(`priorities.${priority}`), value: priority }))
          ]}
          value={filters.priority}
        />
      </div>

      {tasks.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("none")}</EmptyTitle>
            <EmptyDescription>{t("noneHint")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : shown.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchXIcon />
            </EmptyMedia>
            <EmptyTitle>{t("noMatch")}</EmptyTitle>
            <EmptyDescription>{t("noMatchHint")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              onClick={() => {
                setFilters(NO_FILTERS);
                onProjectChange(undefined);
              }}
              variant="outline"
            >
              {t("clearFilters")}
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {TASK_STATES.map((state) => {
            const column = shown.filter((task) => task.state === state);
            return (
              <section aria-label={t(`states.${state}`)} className="flex w-64 shrink-0 flex-col gap-3" key={state}>
                <h2 className="text-heading-h4">
                  {t(`states.${state}`)} <span className="text-mute">{column.length}</span>
                </h2>
                {column.map((task) => {
                  const owner = projects.find((item) => item.id === task.projectId);
                  return owner ? (
                    <TaskCard
                      family={familyOf(task)}
                      key={task.id}
                      members={members.filter((member) => member.projectId === owner.id)}
                      onOpen={() => onOpenChange(task.id)}
                      project={owner}
                      proposal={improvements.find(
                        (item) => item.taskId === task.id && item.state === ImprovementState.PROPOSED
                      )}
                      run={runs.find((run) => run.taskId === task.id && isRunOpen(run.status))}
                      task={task}
                    />
                  ) : null;
                })}
              </section>
            );
          })}
        </div>
      )}

      <TaskSheet
        improvement={improvements.find((item) => item.taskId === open?.id)}
        members={members}
        onClose={() => onOpenChange(undefined)}
        onClosed={returnFocus}
        projectId={project?.id ?? projects[0]?.id ?? ""}
        projects={projects}
        run={runs.find((run) => run.taskId === open?.id && isRunOpen(run.status))}
        task={open}
        tasks={tasks}
      />
    </>
  );
}
