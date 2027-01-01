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
  TableHead,
  TableHeader,
  TableRow,
  toast
} from "@szum-tech/design-system";
import {
  CHECK_INTERVALS,
  type Check,
  CheckOutcome,
  type CheckSettings,
  type Project,
  type Result
} from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { PlayIcon } from "lucide-react";

import { configureCheck, runCheck } from "~/api/checks.ts";
import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { ui } from "~/i18n/index.ts";

import { checkState, formatTime } from "./labels.ts";

type CheckRowProps = {
  check: Check;
  projectName: string;
};

function CheckRow({ check, projectName }: CheckRowProps) {
  const text = ui().schedule;
  const label = `${text.checks[check.kind]}, ${projectName}`;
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
        {text.checks[check.kind]}
        {check.outcome === CheckOutcome.UNKNOWN ? (
          <div className="text-mute whitespace-normal">{check.message}</div>
        ) : null}
        {check.taskId ? (
          <Button asChild className="text-primary-text flex w-fit px-0" size="sm" variant="link">
            <Link search={{ task: check.taskId }} to="/zadania">
              {text.openTask}
            </Link>
          </Button>
        ) : null}
      </TableCell>
      <TableCell>
        <Switch
          aria-label={text.enabledLabel(label)}
          checked={check.enabled}
          onCheckedChange={(enabled) => configure({ enabled })}
        />
      </TableCell>
      <TableCell>
        <Select
          aria-label={text.frequencyLabel(label)}
          className="w-40"
          onValueChange={(value) => configure({ intervalMinutes: Number(value) })}
          value={String(check.intervalMinutes)}
        >
          <SelectContent>
            {CHECK_INTERVALS.map((minutes) => (
              <SelectItem key={minutes} value={String(minutes)}>
                {text.intervals[minutes]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <div>{formatTime(check.lastRunAt)}</div>
        <div className="text-mute">{check.enabled ? text.next(formatTime(check.nextRunAt)) : text.off}</div>
      </TableCell>
      <TableCell>
        <Status variant={state.variant}>
          <StatusIndicator />
          <StatusLabel>{state.label}</StatusLabel>
        </Status>
      </TableCell>
      <TableCell>
        <Button
          aria-label={text.runNowLabel(label)}
          disabled={check.running}
          onClick={() => apply.mutate(() => runCheck(check.projectId, check.kind))}
          size="icon-sm"
          title={text.runNow}
          variant="outline"
        >
          <PlayIcon />
        </Button>
      </TableCell>
    </TableRow>
  );
}

type SchedulePageProps = {
  projects: Array<Project>;
  checks: Array<Check>;
};

export function SchedulePage({ projects, checks }: SchedulePageProps) {
  const text = ui().schedule;

  return (
    <>
      <h1 className="text-heading-h1">{text.title}</h1>
      {projects.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{ui().common.noProjects}</EmptyTitle>
            <EmptyDescription>{text.emptyHint}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        projects.map((project) => (
          <section className="flex flex-col gap-3" key={project.id}>
            <h2 className="text-heading-h3">{project.name}</h2>
            {project.enabled ? null : <p className="text-mute">{text.projectOff}</p>}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{text.check}</TableHead>
                  <TableHead>{text.enabled}</TableHead>
                  <TableHead>{text.frequency}</TableHead>
                  <TableHead>{text.lastRun}</TableHead>
                  <TableHead>{text.result}</TableHead>
                  <TableHead>
                    <span className="sr-only">{ui().common.actions}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {checks
                  .filter((check) => check.projectId === project.id)
                  .map((check) => (
                    <CheckRow check={check} key={check.kind} projectName={project.name} />
                  ))}
              </TableBody>
            </Table>
          </section>
        ))
      )}
    </>
  );
}
