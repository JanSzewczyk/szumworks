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
  EmptyTitle
} from "@szum-tech/design-system";
import { type BoardStatus, type Member, type Project, TASK_STATES, type Task, taskPrompt } from "@szumworks/shared";
import { Link } from "@tanstack/react-router";
import { CircleAlertIcon, CopyIcon, PlusIcon } from "lucide-react";
import * as React from "react";

import { SelectField } from "~/components/select-field.tsx";
import { useRefresh } from "~/hooks/use-refresh.ts";
import { ui } from "~/i18n/index.ts";

import { BoardBar } from "./board-bar.tsx";
import { copyPrompt } from "./copy-prompt.ts";
import { LINE_ORDER, PRIORITY_ORDER, PRIORITY_VARIANTS } from "./labels.ts";
import { TaskSheet } from "./task-sheet.tsx";
import { ALL, matches, NO_FILTERS, type TaskFilters } from "./task-values.ts";

const REFRESH_MS = 30_000;

type TaskCardProps = {
  task: Task;
  project: Project;
  members: Array<Member>;
  onOpen(): void;
};

function TaskCard({ task, project, members, onOpen }: TaskCardProps) {
  const text = ui().tasks;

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
        <span className="flex flex-wrap gap-2">
          <Badge variant={PRIORITY_VARIANTS[task.priority]}>{text.priorities[task.priority]}</Badge>
          <Badge variant="outline">{text.lines[task.line]}</Badge>
          {task.checkKind ? <Badge variant="secondary">{text.guard}</Badge> : null}
          {task.localOnly ? <Badge variant="secondary">{text.local}</Badge> : null}
        </span>
        <Button
          className="self-start"
          onClick={() => void copyPrompt(taskPrompt(task, project, members))}
          size="sm"
          variant="ghost"
        >
          <CopyIcon />
          {text.copy}
        </Button>
      </CardContent>
    </Card>
  );
}

type TasksPageProps = {
  board: BoardStatus;
  tasks: Array<Task>;
  projects: Array<Project>;
  members: Array<Member>;
  /** Id of the task open in the side panel, or "new". */
  openId: string | undefined;
  onOpenChange(id: string | undefined): void;
};

export function TasksPage({ board, tasks, projects, members, openId, onOpenChange }: TasksPageProps) {
  const [filters, setFilters] = React.useState<TaskFilters>(NO_FILTERS);
  /** Kept after the panel closes, to know where focus goes back to. */
  const opener = React.useRef("new");

  const project = projects.find((item) => item.id === filters.projectId);
  const shown = tasks.filter((task) => matches(task, filters));
  const open = openId === "new" ? null : tasks.find((task) => task.id === openId);
  const missing = openId !== undefined && open === undefined;
  useRefresh(REFRESH_MS, open !== undefined);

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

  const text = ui().tasks;

  function filter(patch: Partial<TaskFilters>): void {
    setFilters((current) => ({ ...current, ...patch }));
  }

  if (projects.length === 0) {
    return (
      <>
        <h1 className="text-heading-h1">{text.title}</h1>
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{ui().common.noProjects}</EmptyTitle>
            <EmptyDescription>{text.needsProject}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button asChild>
              <Link to="/projekty/nowy">{ui().common.addProject}</Link>
            </Button>
          </EmptyContent>
        </Empty>
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-heading-h1">{text.title}</h1>
        <Button data-task="new" onClick={() => onOpenChange("new")}>
          <PlusIcon />
          {text.add}
        </Button>
      </div>

      <BoardBar board={board} />

      {missing ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{text.missing}</AlertTitle>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField
          label={ui().common.project}
          onValueChange={(projectId) => filter({ modulePath: ALL, projectId })}
          options={[
            { label: ui().common.all, value: ALL },
            ...projects.map((item) => ({ label: item.name, value: item.id }))
          ]}
          value={filters.projectId}
        />
        <SelectField
          label={ui().common.module}
          onValueChange={(modulePath) => filter({ modulePath })}
          options={[
            { label: ui().common.all, value: ALL },
            ...(project?.modules.map((module) => ({ label: module.name, value: module.path })) ?? [])
          ]}
          value={filters.modulePath}
        />
        <SelectField
          label={text.line}
          onValueChange={(line) => filter({ line })}
          options={[
            { label: ui().common.all, value: ALL },
            ...LINE_ORDER.map((line) => ({ label: text.lines[line], value: line }))
          ]}
          value={filters.line}
        />
        <SelectField
          label={text.priority}
          onValueChange={(priority) => filter({ priority })}
          options={[
            { label: ui().common.all, value: ALL },
            ...PRIORITY_ORDER.map((priority) => ({ label: text.priorities[priority], value: priority }))
          ]}
          value={filters.priority}
        />
      </div>

      {tasks.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{text.none}</EmptyTitle>
            <EmptyDescription>{text.noneHint}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {TASK_STATES.map((state) => {
            const column = shown.filter((task) => task.state === state);
            return (
              <section aria-label={text.states[state]} className="flex w-64 shrink-0 flex-col gap-3" key={state}>
                <h2 className="text-heading-h4">
                  {text.states[state]} <span className="text-mute">{column.length}</span>
                </h2>
                {column.map((task) => {
                  const owner = projects.find((item) => item.id === task.projectId);
                  return owner ? (
                    <TaskCard
                      key={task.id}
                      members={members.filter((member) => member.projectId === owner.id)}
                      onOpen={() => onOpenChange(task.id)}
                      project={owner}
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
        members={members}
        onClose={() => onOpenChange(undefined)}
        onClosed={returnFocus}
        projectId={project?.id ?? projects[0]?.id ?? ""}
        projects={projects}
        task={open}
      />
    </>
  );
}
