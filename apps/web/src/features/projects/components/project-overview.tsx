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
  Spinner
} from "@szum-tech/design-system";
import { formatDateTime } from "@szumworks/shared/i18n/language";
import type { Check } from "@szumworks/shared/schemas/check";
import type { GateRun, Project } from "@szumworks/shared/schemas/project";
import type { RunSummary } from "@szumworks/shared/schemas/run";
import type { Task } from "@szumworks/shared/schemas/task";
import { GateStatus, ProjectStatus, StepStatus } from "@szumworks/shared/types/project";
import { RunStatus } from "@szumworks/shared/types/run";
import { Link } from "@tanstack/react-router";
import { CircleXIcon, HandIcon, PowerOffIcon, TriangleAlertIcon } from "lucide-react";
import * as React from "react";
import { Trans, useTranslation } from "react-i18next";

import { type Reason, ReasonKind } from "~/utils/attention";
import { gateProgress } from "../utils/gate-progress";
import type { ProjectTab } from "../utils/project-tab";

const SHOWN_TASKS = 5;

const ICONS = {
  error: <CircleXIcon aria-hidden="true" className="text-error" />,
  warning: <TriangleAlertIcon aria-hidden="true" className="text-warning-text" />,
  you: <HandIcon aria-hidden="true" className="text-primary-text" />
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
        return { detail: t("attention.noFolderHint"), title: t("page.noRepository", { path: project.path }) };
      case ReasonKind.GATE_FAILS: {
        const failed = latestRun?.steps.find((step) => step.status === StepStatus.FAILED);
        return {
          detail:
            latestRun && failed ? (
              <Trans
                components={{ command: <code className="text-code" /> }}
                i18nKey="attention.commandFailed"
                t={t}
                values={{ command: failed.command, time: formatDateTime(latestRun.startedAt, "medium") }}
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

/** The link to where the reason can be dealt with. */
function ReasonLink({ project, reason: { kind, runId, taskId }, ...props }: TargetProps) {
  if (runId) return <Link {...props} params={{ runId }} to="/runs/$runId" />;
  if (taskId) return <Link {...props} search={{ task: taskId }} to="/tasks" />;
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

type ProjectOverviewProps = {
  project: Project;
  latestRun: GateRun | null;
  reasons: Array<Reason>;
  /** Open runs of this project that want nothing now. */
  working: Array<RunSummary>;
  tasks: Array<Task>;
  checks: Array<Check>;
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
  switching,
  onSwitchOn,
  onPointFolder
}: ProjectOverviewProps) {
  const { t } = useTranslation(["projects", "dashboard", "runs", "tasks"]);
  const wording = useWording(project, latestRun);
  const openTasks = tasks.filter((task) => task.state !== "done");
  const gate = latestRun?.status === GateStatus.RUNNING ? gateProgress(latestRun.steps) : null;

  return (
    <div className="grid gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-8">
        {project.description ? <p className="break-words whitespace-pre-line">{project.description}</p> : null}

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
            <ItemGroup>
              {reasons.map((reason) => {
                const { title, detail } = wording(reason);
                return (
                  <Item key={reason.key} role="listitem" variant="outline">
                    <ItemMedia variant="icon">{ICONS[KIND_ICONS[reason.kind]]}</ItemMedia>
                    <ItemContent className="min-w-0 basis-60">
                      <ItemTitle className="flex-wrap wrap-anywhere">
                        {title}
                        {reason.urgent ? <Badge variant="error">{t("dashboard:urgent")}</Badge> : null}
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
                            {t(`attention.kinds.${reason.kind}.action`)}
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
            <ItemGroup>
              {working.map((run) => (
                <Item key={run.id} role="listitem" variant="outline">
                  <ItemMedia variant="icon">
                    <Spinner aria-label={t("marks.running")} className="text-primary-text" />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle className="wrap-anywhere">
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
                </Item>
              ))}
            </ItemGroup>
          </Section>
        ) : null}

        <dl className="grid grid-cols-2 gap-x-8 gap-y-6 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <dt className="text-mute">{t("tiles.openTasks")}</dt>
            <dd className="text-heading-h2">
              <Link className="hover:underline" to="/tasks">
                {openTasks.length}
              </Link>
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-mute">{t("tiles.checks")}</dt>
            <dd className="text-heading-h2">
              <Link
                className="hover:underline"
                params={{ projectId: project.id }}
                search={{ tab: "schedule" }}
                to="/projects/$projectId"
              >
                {t("tiles.checksValue", {
                  enabled: checks.filter((check) => check.enabled).length,
                  total: checks.length
                })}
              </Link>
            </dd>
          </div>
        </dl>
      </div>

      {openTasks.length > 0 ? (
        <div className="flex min-w-0 flex-col gap-8">
          <Section
            action={
              <Button asChild size="xs" variant="ghost">
                <Link to="/tasks">{t("openTasks.board")}</Link>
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
                    search={{ task: task.id }}
                    to="/tasks"
                  >
                    {task.title}
                  </Link>
                  <span className="text-small shrink-0">{t(`tasks:states.${task.state}`)}</span>
                </li>
              ))}
            </ul>
          </Section>
        </div>
      ) : null}
    </div>
  );
}
