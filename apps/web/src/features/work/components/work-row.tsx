import { TableCell, TableRow } from "@szum-tech/design-system";
import type { TaskPriority } from "@szumworks/shared/types/task";
import { WorkAgent } from "@szumworks/shared/types/work";
import { Link } from "@tanstack/react-router";
import { HardHatIcon, type LucideIcon, ShieldCheckIcon } from "lucide-react";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { PriorityIcon } from "~/features/tasks";
import { stateText, type WorkStateValue } from "../utils/state-text";
import { WorkState, WorkStateIcon } from "./work-state";

const AGENT_ICONS: Record<WorkAgent, LucideIcon> = {
  [WorkAgent.FOREMAN]: HardHatIcon,
  [WorkAgent.GUARD]: ShieldCheckIcon
};

/** One row of the table, in words. */
export type WorkEntry = {
  key: string;
  title: string;
  /** Only in a table with the work of both agents. */
  agent?: WorkAgent;
  /** What a click on the row opens; a run goes before its task. */
  runId?: string | null;
  taskId?: string | null;
  /** `null` for recurring work, and nothing when it is not known. */
  priority?: TaskPriority | null | undefined;
  projectName: string;
  state: WorkStateValue;
  /** The last column: a time or a button. */
  end?: React.ReactNode;
};

/** The link covers the whole row; what has to be clickable or hovered by itself stands above it. */
const COVER = "font-medium wrap-anywhere after:absolute after:inset-0";

function Title({ title, runId, taskId }: Pick<WorkEntry, "runId" | "taskId" | "title">) {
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

type AgentProps = {
  agent: WorkAgent;
};

function Agent({ agent }: AgentProps) {
  const { t } = useTranslation("work");
  const Icon = AGENT_ICONS[agent];

  return (
    <span className="flex items-center gap-2">
      <Icon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
      {t(`agents.${agent}`)}
    </span>
  );
}

type WorkRowProps = {
  entry: WorkEntry;
};

/** One piece of work of the foreman or the guard. On a narrow screen everything but the last column goes under the name. */
export function WorkRow({ entry }: WorkRowProps) {
  const { t } = useTranslation("work");
  const { agent, end, priority, projectName, state } = entry;
  const detail = state.phase === "held" ? state.detail : undefined;

  return (
    <TableRow className="relative">
      {agent ? (
        <TableCell className="w-8 py-3 pr-0 lg:hidden">
          <span className="flex">
            <WorkStateIcon state={state} />
          </span>
        </TableCell>
      ) : null}
      <TableCell className="w-10 py-3 pr-0">
        {priority === undefined ? null : (
          <span className="relative z-10 inline-flex align-middle">
            <PriorityIcon isFocusable={false} priority={priority} />
          </span>
        )}
      </TableCell>
      <TableCell className="py-3 whitespace-normal">
        <Title {...entry} />
        <span className="text-small block wrap-anywhere lg:hidden">
          {[agent ? t(`agents.${agent}`) : "", projectName, stateText(state, t), detail].filter(Boolean).join(", ")}
        </span>
      </TableCell>
      {agent ? (
        <TableCell className="whitespace-normal max-lg:hidden">
          <Agent agent={agent} />
        </TableCell>
      ) : null}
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
