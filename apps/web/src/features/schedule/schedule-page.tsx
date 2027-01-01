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
import { CHECK_INTERVALS, type Check, CheckOutcome, type CheckSettings, type Project } from "@szumworks/shared";
import { Link, useRouter } from "@tanstack/react-router";
import { PlayIcon } from "lucide-react";

import { configureCheck, runCheck } from "~/api/checks.ts";
import { useRefresh } from "~/hooks/use-refresh.ts";

import { CHECK_LABELS, checkState, formatTime, INTERVAL_LABELS } from "./labels.ts";

const REFRESH_MS = 30_000;
const RUNNING_REFRESH_MS = 3000;

type CheckRowProps = {
  check: Check;
  projectName: string;
};

function CheckRow({ check, projectName }: CheckRowProps) {
  const router = useRouter();
  const label = `${CHECK_LABELS[check.kind]}, ${projectName}`;
  const state = checkState(check);

  async function apply(request: Promise<[Error, null] | [null, unknown]>): Promise<void> {
    const [error] = await request;
    if (error) toast.error(error.message);
    await router.invalidate();
  }

  function configure(patch: Partial<CheckSettings>): void {
    const { enabled, intervalMinutes } = check;
    void apply(configureCheck(check.projectId, check.kind, { enabled, intervalMinutes, ...patch }));
  }

  return (
    <TableRow>
      <TableCell className="whitespace-normal">
        {CHECK_LABELS[check.kind]}
        {check.outcome === CheckOutcome.UNKNOWN ? (
          <div className="text-mute whitespace-normal">{check.message}</div>
        ) : null}
        {check.taskId ? (
          <Button asChild className="text-primary-text flex w-fit px-0" size="sm" variant="link">
            <Link search={{ task: check.taskId }} to="/zadania">
              Otwórz zadanie
            </Link>
          </Button>
        ) : null}
      </TableCell>
      <TableCell>
        <Switch
          aria-label={`Włączona: ${label}`}
          checked={check.enabled}
          onCheckedChange={(enabled) => configure({ enabled })}
        />
      </TableCell>
      <TableCell>
        <Select
          aria-label={`Częstotliwość: ${label}`}
          className="w-40"
          onValueChange={(value) => configure({ intervalMinutes: Number(value) })}
          value={String(check.intervalMinutes)}
        >
          <SelectContent>
            {CHECK_INTERVALS.map((minutes) => (
              <SelectItem key={minutes} value={String(minutes)}>
                {INTERVAL_LABELS[minutes]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <div>{formatTime(check.lastRunAt)}</div>
        <div className="text-mute">{check.enabled ? `następny ${formatTime(check.nextRunAt)}` : "wyłączona"}</div>
      </TableCell>
      <TableCell>
        <Status variant={state.variant}>
          <StatusIndicator />
          <StatusLabel>{state.label}</StatusLabel>
        </Status>
      </TableCell>
      <TableCell>
        <Button
          aria-label={`Uruchom teraz: ${label}`}
          disabled={check.running}
          onClick={() => void apply(runCheck(check.projectId, check.kind))}
          size="icon-sm"
          title="Uruchom teraz"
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
  useRefresh(checks.some((check) => check.running) ? RUNNING_REFRESH_MS : REFRESH_MS);

  return (
    <>
      <h1 className="text-heading-h1">Harmonogram</h1>
      {projects.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>Brak projektów</EmptyTitle>
            <EmptyDescription>Kontrole pojawią się po dodaniu projektu.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        projects.map((project) => (
          <section className="flex flex-col gap-3" key={project.id}>
            <h2 className="text-heading-h3">{project.name}</h2>
            {project.enabled ? null : (
              <p className="text-mute">Projekt jest wyłączony, więc kontrole nie ruszają same.</p>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kontrola</TableHead>
                  <TableHead>Włączona</TableHead>
                  <TableHead>Częstotliwość</TableHead>
                  <TableHead>Ostatni start</TableHead>
                  <TableHead>Wynik</TableHead>
                  <TableHead>
                    <span className="sr-only">Akcje</span>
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
