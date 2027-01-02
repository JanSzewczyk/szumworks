import {
  Badge,
  Button,
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  Progress,
  Skeleton,
  Spinner
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { ProjectActivity, RepositoryDetails } from "@szumworks/shared/schemas/activity";
import type { Check } from "@szumworks/shared/schemas/check";
import type { GateRun, Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { CheckKind } from "@szumworks/shared/types/check";
import { FolderState, GateStatus, ProjectStatus, StepStatus } from "@szumworks/shared/types/project";
import { RunStatus } from "@szumworks/shared/types/run";
import { Link } from "@tanstack/react-router";
import { CircleXIcon, HandIcon, PowerOffIcon, TriangleAlertIcon } from "lucide-react";
import * as React from "react";
import { Trans, useTranslation } from "react-i18next";

import { Elapsed } from "~/components/ui/elapsed";
import { type Reason, ReasonKind } from "~/utils/attention";
import { formatNumber } from "~/utils/format";
import { totals, weekRows } from "../utils/activity";
import { gateProgress } from "../utils/gate-progress";
import type { ProjectTab } from "../utils/project-tab";
import { RecentEvents } from "./recent-events";

const SHOWN_TASKS = 5;

/** Rows joined into one panel. */
const PANEL = "border-border bg-card gap-0 rounded border";
const PANEL_ROW = "not-first:border-t-border gap-4 rounded-none border-x-0 border-b-0 p-4 first:border-t-0";
const PANEL_ICON = "self-center! translate-y-0!";

/** The chart library is heavy, so it comes only when a chart is drawn. */
const ActivityChart = React.lazy(() => import("./activity-chart"));

const ICONS = {
  error: <CircleXIcon aria-hidden="true" className="text-error size-5" />,
  warning: <TriangleAlertIcon aria-hidden="true" className="text-warning-text size-5" />,
  you: <HandIcon aria-hidden="true" className="text-primary-text size-5" />
};

const KIND_ICONS: Record<ReasonKind, keyof typeof ICONS> = {
  [ReasonKind.BLOCKED]: "error",
  [ReasonKind.CHECK_TASK]: "error",
  [ReasonKind.CI_FAILED]: "error",
  [ReasonKind.DECISION]: "you",
  [ReasonKind.GATE_FAILS]: "error",
  [ReasonKind.MERGE]: "you",
  [ReasonKind.NO_FOLDER]: "warning",
  [ReasonKind.PLAN]: "you",
  [ReasonKind.QUESTION]: "you",
  [ReasonKind.SPEC]: "you",
  [ReasonKind.STOPPED]: "warning",
  [ReasonKind.TASK_BLOCKED]: "error",
  [ReasonKind.TASK_REVIEW]: "you",
  [ReasonKind.UNCHECKED]: "warning"
};

type Wording = { title: string; detail: React.ReactNode };

function useWording(project: Project, latestRun: GateRun | null): (reason: Reason) => Wording {
  const { t } = useTranslation(["projects", "schedule"]);

  return ({ kind, subject, checkKind }) => {
    switch (kind) {
      case ReasonKind.NO_FOLDER:
        return { detail: t("attention.noFolderHint"), title: t("page.noRepository", { path: project.pathLabel }) };
      case ReasonKind.GATE_FAILS: {
        const failed = latestRun?.steps.find((step) => step.status === StepStatus.FAILED);
        return {
          detail:
            latestRun && failed ? (
              <Trans
                components={{ command: <code className="text-code" /> }}
                i18nKey={failed.exitCode === null ? "attention.commandFailed" : "attention.commandExited"}
                t={t}
                values={{
                  code: failed.exitCode,
                  command: failed.command,
                  time: formatDateTime(latestRun.startedAt, "medium")
                }}
              />
            ) : (
              t("attention.gateFailsHint")
            ),
          title: t("attention.kinds.gate-fails.title")
        };
      }
      case ReasonKind.CHECK_TASK:
        return { detail: t("attention.checkTaskHint"), title: subject };
      case ReasonKind.UNCHECKED:
        return {
          detail: subject,
          title: t("attention.kinds.unchecked.title", {
            check: checkKind ? t(`schedule:checks.${checkKind}`) : ""
          })
        };
      default:
        return { detail: subject, title: t(`attention.kinds.${kind}.title`) };
    }
  };
}

type TargetProps = {
  project: Project;
  reason: Reason;
  children?: React.ReactNode;
};

/** A name no agent has any more is put right in the team. */
function isOutdatedName({ kind, checkKind }: Reason): boolean {
  return kind === ReasonKind.CHECK_TASK && checkKind === CheckKind.NAMES;
}

/** The link to where the reason can be dealt with. */
function ReasonLink({ project, reason, ...props }: TargetProps) {
  const { kind, runId, taskId } = reason;
  if (isOutdatedName(reason))
    return <Link {...props} params={{ projectId: project.id }} to="/projects/$projectId/team" />;
  if (runId) return <Link {...props} params={{ runId }} to="/runs/$runId" />;
  if (taskId) return <Link {...props} search={{ projectId: project.id, task: taskId }} to="/tasks" />;
  const tabs: Partial<Record<ReasonKind, ProjectTab>> = {
    [ReasonKind.GATE_FAILS]: "gate",
    [ReasonKind.UNCHECKED]: "schedule"
  };
  const tab = tabs[kind] ?? "config";
  return <Link {...props} params={{ projectId: project.id }} search={{ tab }} to="/projects/$projectId" />;
}

type SectionProps = {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
};

function Section({ title, action, children }: SectionProps) {
  const id = React.useId();

  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-heading-h4" id={id}>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The tag of the newest release; a dash until GitHub answers. */
function Release({ details }: { details: RepositoryDetails | undefined }) {
  const { t } = useTranslation("projects");
  if (!details) return "–";
  if (!details.release) return t("tiles.noRelease");
  return (
    <a className="hover:underline" href={details.release.url} rel="noreferrer" target="_blank">
      {details.release.tag}
    </a>
  );
}

type TilesProps = {
  projectId: string;
  /** Absent where there is no history; a dash where it cannot be read. */
  commits: string | null;
  openTasks: number;
  checks: Array<Check>;
  details: RepositoryDetails | undefined;
};

/** The numbers of the project. */
function Tiles({ projectId, commits, openTasks, checks, details }: TilesProps) {
  const { t } = useTranslation("projects");

  return (
    <dl className="grid grid-cols-2 gap-x-8 gap-y-6 lg:grid-cols-4">
      {commits === null ? null : (
        <div className="flex flex-col gap-1">
          <dt className="text-mute">{t("tiles.commits")}</dt>
          <dd className="text-heading-h2">{commits}</dd>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <dt className="text-mute">{t("tiles.openTasks")}</dt>
        <dd className="text-heading-h2">
          <Link className="hover:underline" search={{ projectId }} to="/tasks">
            {openTasks}
          </Link>
        </dd>
      </div>
      <div className="flex flex-col gap-1">
        <dt className="text-mute">{t("tiles.checks")}</dt>
        <dd className="text-heading-h2">
          <Link
            className="hover:underline"
            params={{ projectId }}
            search={{ tab: "schedule" }}
            to="/projects/$projectId"
          >
            {t("tiles.checksValue", { enabled: checks.filter((check) => check.enabled).length, total: checks.length })}
          </Link>
        </dd>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <dt className="text-mute">{t("tiles.release")}</dt>
        <dd className="text-heading-h2 break-words">
          <Release details={details} />
        </dd>
      </div>
    </dl>
  );
}

type AsideProps = {
  projectId: string;
  events: ProjectActivity["events"];
  openTasks: Array<Task>;
};

/** The column beside the overview: recent events above open tasks. */
function Aside({ projectId, events, openTasks }: AsideProps) {
  const { t } = useTranslation(["projects", "tasks"]);
  if (events.length === 0 && openTasks.length === 0) return null;

  return (
    <div className="flex min-w-0 flex-col gap-8">
      {events.length > 0 ? (
        <Section title={t("events.title")}>
          <RecentEvents events={events} />
        </Section>
      ) : null}
      {openTasks.length > 0 ? (
        <Section
          action={
            <Button asChild size="xs" variant="ghost">
              <Link search={{ projectId }} to="/tasks">
                {t("openTasks.board")}
              </Link>
            </Button>
          }
          title={t("openTasks.title")}
        >
          <ul className="flex flex-col">
            {openTasks.slice(0, SHOWN_TASKS).map((task) => (
              <li
                className="border-border flex items-baseline justify-between gap-4 py-2 not-first:border-t"
                key={task.id}
              >
                <Link
                  className="text-body-sm min-w-0 wrap-anywhere hover:underline"
                  search={{ projectId, task: task.id }}
                  to="/tasks"
                >
                  {task.title}
                </Link>
                <span className="text-small shrink-0">{t(`tasks:states.${task.state}`)}</span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </div>
  );
}

type ProjectOverviewProps = {
  project: Project;
  latestRun: GateRun | null;
  reasons: Array<Reason>;
  /** Open runs of this project that want nothing now. */
  working: Array<RunSummary>;
  tasks: Array<Task>;
  checks: Array<Check>;
  /** Absent for a project added since the activity was read. */
  activity: ProjectActivity | undefined;
  weeks: Array<string>;
  /** What GitHub says; absent while it is asked and when it cannot be. */
  details: RepositoryDetails | undefined;
  switching: boolean;
  onSwitchOn(): void;
  /** Opens the folder browser for a project whose folder is gone; `opener` gets the focus back. */
  onPointFolder(opener: HTMLElement): void;
};

export function ProjectOverview({
  project,
  latestRun,
  reasons,
  working,
  tasks,
  checks,
  activity,
  weeks,
  details,
  switching,
  onSwitchOn,
  onPointFolder
}: ProjectOverviewProps) {
  const { t } = useTranslation(["projects", "common", "dashboard", "runs"]);
  const wording = useWording(project, latestRun);
  const openTasks = tasks.filter((task) => task.state !== "done");
  const gate = latestRun?.status === GateStatus.RUNNING ? gateProgress(latestRun.steps) : null;
  /** Without the folder there is no history to show. */
  const present = project.folderState === FolderState.OK;
  const description = project.description || details?.description;
  const rows = weekRows(weeks, activity);
  const events = present ? (activity?.events ?? []) : [];

  return (
    <div className="grid gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-8">
        {description ? <p className="max-w-3xl break-words whitespace-pre-line">{description}</p> : null}

        {project.enabled ? null : (
          <Item variant="outline">
            <ItemMedia variant="icon">
              <PowerOffIcon aria-hidden="true" />
            </ItemMedia>
            <ItemContent className="basis-60">
              <ItemTitle>{t("switchedOff.title")}</ItemTitle>
              <ItemDescription className="line-clamp-none">{t("switchedOff.hint")}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button loading={switching} onClick={onSwitchOn} size="sm">
                {t("menu.switchOn")}
              </Button>
            </ItemActions>
          </Item>
        )}

        {reasons.length > 0 ? (
          <Section title={t("attention.title")}>
            <ItemGroup className={PANEL}>
              {reasons.map((reason) => {
                const { title, detail } = wording(reason);
                return (
                  <Item className={PANEL_ROW} key={reason.key} role="listitem">
                    <ItemMedia className={PANEL_ICON} variant="icon">
                      {ICONS[KIND_ICONS[reason.kind]]}
                    </ItemMedia>
                    <ItemContent className="min-w-0 basis-60">
                      <ItemTitle className="text-body-default flex-wrap font-medium wrap-anywhere">
                        {title}
                        {reason.kind === ReasonKind.QUESTION ? (
                          <Badge variant="error">{t("dashboard:urgent")}</Badge>
                        ) : null}
                      </ItemTitle>
                      <ItemDescription className="wrap-anywhere">{detail}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      {reason.kind === ReasonKind.NO_FOLDER ? (
                        <Button onClick={(event) => onPointFolder(event.currentTarget)} size="sm" variant="outline">
                          {t(`attention.kinds.${reason.kind}.action`)}
                        </Button>
                      ) : (
                        <Button asChild size="sm" variant="outline">
                          <ReasonLink project={project} reason={reason}>
                            {isOutdatedName(reason)
                              ? t("attention.viewTeam")
                              : t(`attention.kinds.${reason.kind}.action`)}
                          </ReasonLink>
                        </Button>
                      )}
                    </ItemActions>
                  </Item>
                );
              })}
            </ItemGroup>
          </Section>
        ) : null}

        {gate ? (
          <Item variant="outline">
            <ItemMedia variant="icon">
              <Spinner aria-hidden="true" className="text-primary-text" />
            </ItemMedia>
            <ItemContent className="basis-60 gap-2">
              <ItemTitle>
                {project.status === ProjectStatus.UNCHECKED
                  ? t("gateProgress.first", gate)
                  : t("gate.headline.running", gate)}
              </ItemTitle>
              <Progress aria-label={t("gateProgress.label")} value={((gate.current - 1) / gate.total) * 100} />
            </ItemContent>
            <ItemActions>
              <Button asChild size="sm" variant="outline">
                <Link params={{ projectId: project.id }} search={{ tab: "gate" }} to="/projects/$projectId">
                  {t("gateProgress.view")}
                </Link>
              </Button>
            </ItemActions>
          </Item>
        ) : null}

        {working.length > 0 ? (
          <Section title={t("dashboard:working")}>
            <ItemGroup className={PANEL}>
              {working.map((run) => (
                <Item className={PANEL_ROW} key={run.id} role="listitem">
                  <ItemMedia className={PANEL_ICON} variant="icon">
                    <Spinner aria-label={t("marks.running")} className="text-primary-text size-5" />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle className="text-body-default font-medium wrap-anywhere">
                      <Link className="hover:underline" params={{ runId: run.id }} to="/runs/$runId">
                        {run.task.title}
                      </Link>
                    </ItemTitle>
                    <ItemDescription>
                      {run.status === RunStatus.RUNNING && run.currentStep
                        ? t(`runs:steps.${run.currentStep.kind}`)
                        : t(`runs:status.${run.status}`)}
                    </ItemDescription>
                  </ItemContent>
                  {run.status === RunStatus.RUNNING && run.currentStep ? (
                    <span className="text-small shrink-0 tabular-nums">
                      <Elapsed rough since={run.currentStep.startedAt}>
                        {(duration) => t("common:since", { duration })}
                      </Elapsed>
                    </span>
                  ) : null}
                </Item>
              ))}
            </ItemGroup>
          </Section>
        ) : null}

        <Tiles
          checks={checks}
          commits={present ? (activity?.commits ? formatNumber(totals(rows).commits) : "–") : null}
          details={details}
          openTasks={openTasks.length}
          projectId={project.id}
        />

        {present ? (
          <Section
            action={
              <>
                <span className="text-mute me-auto">{t("activity.length")}</span>
                <Button asChild size="xs" variant="ghost">
                  <Link search={{ projectId: project.id }} to="/runs">
                    {t("activity.runs")}
                  </Link>
                </Button>
              </>
            }
            title={t("activity.title")}
          >
            <React.Suspense fallback={<Skeleton className="h-52 w-full" />}>
              <ActivityChart rows={rows} />
            </React.Suspense>
          </Section>
        ) : null}
      </div>

      <Aside events={events} openTasks={openTasks} projectId={project.id} />
    </div>
  );
}
