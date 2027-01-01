import {
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Select,
  SelectContent,
  SelectItem,
  Status,
  StatusIndicator,
  StatusLabel,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableRow,
  toast
} from "@szum-tech/design-system";
import { CHECK_INTERVALS } from "@szumworks/shared/constants/check";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { Check, CheckSettings } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import type { Routine, RoutineSettings } from "@szumworks/shared/schemas/routine";
import type { Member } from "@szumworks/shared/schemas/team";
import { CheckOutcome } from "@szumworks/shared/types/check";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { PlayIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { configureRoutine, runRoutine } from "~/features/factory/api/factory";
import { addHunter } from "~/features/team/api/team";
import { configureCheck, runCheck } from "../api/checks";
import { RoutinesTable } from "../components/routines-table";
import { ScheduleHeader } from "../components/schedule-header";
import { checkState, formatTime } from "../utils/labels";

type CheckRowProps = {
  check: Check;
  projectName: string;
};

function CheckRow({ check, projectName }: CheckRowProps) {
  const { t } = useTranslation("schedule");
  const label = `${t(`checks.${check.kind}`)}, ${projectName}`;
  const state = checkState(check);

  const apply = useMutation({
    mutationFn: (request: () => Promise<Result<unknown>>) => unwrap(request()),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queries.checks().queryKey })
  });

  function configure(patch: Partial<CheckSettings>): void {
    const { enabled, intervalMinutes } = check;
    apply.mutate(() => configureCheck(check.projectId, check.kind, { enabled, intervalMinutes, ...patch }));
  }

  return (
    <TableRow>
      <TableCell className="whitespace-normal">
        {t(`checks.${check.kind}`)}
        {check.outcome === CheckOutcome.UNKNOWN ? (
          <div className="text-mute whitespace-normal">{check.message}</div>
        ) : null}
        {check.taskId ? (
          <Button asChild className="text-primary-text flex w-fit px-0" size="sm" variant="link">
            <Link search={{ task: check.taskId }} to="/tasks">
              {t("openTask")}
            </Link>
          </Button>
        ) : null}
      </TableCell>
      <TableCell>
        <Switch
          aria-label={t("enabledLabel", { label })}
          checked={check.enabled}
          onCheckedChange={(enabled) => configure({ enabled })}
        />
      </TableCell>
      <TableCell>
        <Select
          aria-label={t("frequencyLabel", { label })}
          className="w-40"
          onValueChange={(value) => configure({ intervalMinutes: Number(value) })}
          value={String(check.intervalMinutes)}
        >
          <SelectContent>
            {CHECK_INTERVALS.map((minutes) => (
              <SelectItem key={minutes} value={String(minutes)}>
                {t(`intervals.${minutes}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <div>{formatTime(check.lastRunAt)}</div>
        <div className="text-mute">{check.enabled ? t("next", { time: formatTime(check.nextRunAt) }) : t("off")}</div>
      </TableCell>
      <TableCell>
        <Status variant={state.variant}>
          <StatusIndicator />
          <StatusLabel>{state.label}</StatusLabel>
        </Status>
      </TableCell>
      <TableCell>
        <Button
          aria-label={t("runNowLabel", { label })}
          disabled={check.running}
          onClick={() => apply.mutate(() => runCheck(check.projectId, check.kind))}
          size="icon-sm"
          title={t("runNow")}
          variant="outline"
        >
          <PlayIcon />
        </Button>
      </TableCell>
    </TableRow>
  );
}

type RoutinesProps = {
  project: Project;
  routines: Array<Routine>;
  members: Array<Member>;
};

function Routines({ project, routines, members }: RoutinesProps) {
  const navigate = useNavigate();

  const configure = useMutation({
    mutationFn: ({ kind, settings }: { kind: Routine["kind"]; settings: RoutineSettings }) =>
      unwrap(configureRoutine(project.id, kind, settings)),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queries.routines().queryKey })
  });
  const start = useMutation({
    mutationFn: ({ kind }: Routine) => unwrap(runRoutine(project.id, kind)),
    onError: (error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queries.routines().queryKey }),
    onSuccess: ({ id }) => navigate({ params: { runId: id }, to: "/runs/$runId" })
  });

  const hire = useMutation({
    mutationFn: () => unwrap(addHunter(project.id)),
    onError: (error) => toast.error(error.message),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.team(project.id).queryKey }),
        queryClient.invalidateQueries({ queryKey: queries.routines().queryKey })
      ])
  });

  return (
    <RoutinesTable
      members={members}
      onAddHunter={() => hire.mutate()}
      onConfigure={({ kind }, settings) => configure.mutate({ kind, settings })}
      onRun={(routine) => start.mutate(routine)}
      pending={configure.isPending || hire.isPending || start.isPending}
      project={project}
      routines={routines}
    />
  );
}

type SchedulePageProps = {
  projects: Array<Project>;
  checks: Array<Check>;
  routines: Array<Routine>;
  members: Array<Member>;
  factoryEnabled: boolean;
};

export function SchedulePage({ projects, checks, routines, members, factoryEnabled }: SchedulePageProps) {
  const { t } = useTranslation(["schedule", "common"]);

  return (
    <>
      <h1 className="text-heading-h1">{t("title")}</h1>
      {projects.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{t("common:noProjects")}</EmptyTitle>
            <EmptyDescription>{t("emptyHint")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        projects.map((project) => (
          <section className="flex flex-col gap-3" key={project.id}>
            <h2 className="text-heading-h3">{project.name}</h2>
            {project.enabled ? null : <p className="text-mute">{t("projectOff")}</p>}
            <Table>
              <ScheduleHeader columns={[t("check"), t("enabled"), t("frequency"), t("lastRun"), t("result")]} />
              <TableBody>
                {checks
                  .filter((check) => check.projectId === project.id)
                  .map((check) => (
                    <CheckRow check={check} key={check.kind} projectName={project.name} />
                  ))}
              </TableBody>
            </Table>
            {project.enabled && !factoryEnabled ? <p className="text-mute">{t("factoryOff")}</p> : null}
            <Routines
              members={members.filter((member) => member.projectId === project.id)}
              project={project}
              routines={routines.filter((routine) => routine.projectId === project.id)}
            />
          </section>
        ))
      )}
    </>
  );
}
