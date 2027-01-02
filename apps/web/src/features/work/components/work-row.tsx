import { TableCell, TableRow } from "@szum-tech/design-system";
import type { TaskPriority } from "@szumworks/shared/types/task";
import { Link } from "@tanstack/react-router";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { PriorityIcon } from "~/features/tasks";
import { WorkState, type WorkStateValue } from "./work-state";

export type WorkItem = {
  key: string;
  title: string;
  /** What a click on the row opens; a run goes before its task. */
  runId?: string;
  taskId?: string;
  /** `null` for recurring work, and nothing when it is not known. */
  priority?: TaskPriority | null;
  projectName: string;
  state: WorkStateValue;
  /** The last column: a time or a button. */
  end?: React.ReactNode;
};

/** The link covers the whole row; what has to be clickable or hovered by itself stands above it. */
const COVER = "font-medium wrap-anywhere after:absolute after:inset-0";

function Title({ title, runId, taskId }: Pick<WorkItem, "runId" | "taskId" | "title">) {
  if (runId) {
    return (
      <Link className={COVER} params={{ runId }} to="/runs/$runId">
        {title}
      </Link>
    );
  }
  if (taskId) {
    return (
      <Link className={COVER} search={{ task: taskId }} to="/tasks">
        {title}
      </Link>
    );
  }
  return <span className="font-medium wrap-anywhere">{title}</span>;
}

type WorkRowProps = {
  item: WorkItem;
};

/** One piece of work of the foreman or the guard. On a narrow screen the project and the state go under the name. */
export function WorkRow({ item }: WorkRowProps) {
  const { t } = useTranslation("work");
  const { end, priority, projectName, state } = item;
  const detail = state.phase === "held" ? state.detail : undefined;

  return (
    <TableRow className="relative">
      <TableCell className="w-10 py-3 pr-0">
        {priority === undefined ? null : (
          <span className="relative z-10 inline-flex align-middle">
            <PriorityIcon priority={priority} />
          </span>
        )}
      </TableCell>
      <TableCell className="py-3 whitespace-normal">
        <Title {...item} />
        <span className="text-small block wrap-anywhere lg:hidden">
          {[projectName, state.phase === "queued" ? t("queued") : state.text, detail].filter(Boolean).join(", ")}
        </span>
      </TableCell>
      <TableCell className="wrap-anywhere whitespace-normal max-lg:hidden">{projectName}</TableCell>
      <TableCell className="whitespace-normal max-lg:hidden">
        <WorkState state={state} />
        {detail ? <span className="text-small mt-1 block wrap-anywhere">{detail}</span> : null}
      </TableCell>
      <TableCell className="text-muted-foreground text-right max-lg:w-px">
        {/* A button has to lie above the link of the row. */}
        {typeof end === "string" ? end : <span className="text-foreground relative z-10">{end}</span>}
      </TableCell>
    </TableRow>
  );
}
