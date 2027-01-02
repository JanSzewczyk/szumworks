import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@szum-tech/design-system";
import type { ActivityOverview, ProjectActivity } from "@szumworks/shared/schemas/activity";
import type { Project } from "@szumworks/shared/schemas/project";
import { Link } from "@tanstack/react-router";
import type * as React from "react";
import { useTranslation } from "react-i18next";

import { formatDuration } from "~/utils/format";
import { useNow } from "~/utils/use-now";
import { busiestWeek, latestFirst, weekRows } from "../utils/activity";
import { ActivitySpark } from "./activity-spark";
import { useEventWords } from "./event-words";
import { StatusBadges } from "./status-badges";

type LatestProps = {
  project: Project;
  activity: ProjectActivity | undefined;
  now: Date;
};

/** The gate that runs now, or else the newest event. */
function Latest({ project, activity, now }: LatestProps) {
  const { t } = useTranslation(["projects", "common"]);
  const words = useEventWords(now);
  const event = activity?.events[0];
  const running = activity?.gateStartedAt ?? null;
  if (!running && !event) return <span className="text-mute">{t("latest.nothing")}</span>;

  const what = running ? t("latest.running") : event ? words.brief(event, project.mainBranch) : "";
  const when = running
    ? t("common:since", { duration: formatDuration(Math.max(0, now.getTime() - Date.parse(running))) })
    : event
      ? words.when(event.at)
      : "";

  return (
    <div className="flex flex-col gap-1 max-md:flex-row max-md:flex-wrap max-md:items-center max-md:gap-x-2">
      <span className="text-body-sm">{what}</span>
      <span className="text-small">{when}</span>
    </div>
  );
}

type ProjectsTableProps = {
  projects: Array<Project>;
  overview: ActivityOverview;
  renderActions(project: Project): React.ReactNode;
  now?: Date;
};

/** A table on a wide screen; on a narrow one every row is stacked. */
export function ProjectsTable({ projects, overview, renderActions, now: fixed }: ProjectsTableProps) {
  const { t } = useTranslation(["projects", "common"]);
  const now = useNow(
    overview.projects.some((item) => item.gateStartedAt),
    fixed
  );
  const rows = latestFirst(projects, overview.projects).map((project) => {
    const activity = overview.projects.find((item) => item.projectId === project.id);
    return { activity, project, weeks: weekRows(overview.weeks, activity) };
  });
  const max = busiestWeek(rows.map((row) => row.weeks));

  return (
    <Table>
      <TableHeader className="max-md:sr-only">
        <TableRow>
          <TableHead>{t("common:project")}</TableHead>
          <TableHead>{t("list.activity")}</TableHead>
          <TableHead>{t("list.latest")}</TableHead>
          <TableHead>{t("state")}</TableHead>
          <TableHead>
            <span className="sr-only">{t("list.actions")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ project, activity, weeks }) => (
          <TableRow className="max-md:relative max-md:flex max-md:flex-col max-md:gap-3 max-md:py-4" key={project.id}>
            <TableCell className="py-4 whitespace-normal max-md:p-0 max-md:pe-10">
              <div className="flex flex-col gap-1">
                <Link
                  className="text-body-default w-fit font-medium wrap-anywhere hover:underline"
                  params={{ projectId: project.id }}
                  to="/projects/$projectId"
                >
                  {project.name}
                </Link>
                <span className="text-small font-code! break-all">{project.pathLabel}</span>
              </div>
            </TableCell>
            <TableCell className="py-4 max-md:p-0">
              <ActivitySpark max={max} rows={weeks} />
            </TableCell>
            <TableCell className="py-4 whitespace-normal max-md:order-last max-md:p-0">
              <Latest activity={activity} now={now} project={project} />
            </TableCell>
            <TableCell className="py-4 max-md:p-0">
              <StatusBadges checking={Boolean(activity?.gateStartedAt)} project={project} />
            </TableCell>
            <TableCell className="py-4 text-end max-md:absolute max-md:end-0 max-md:top-2 max-md:p-0">
              {renderActions(project)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
