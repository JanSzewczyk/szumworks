import { Alert, AlertDescription, AlertTitle, Button, Tabs, TabsContent, toast } from "@szum-tech/design-system";
import { FolderState, GateStatus, LineKind } from "@szumworks/shared/types/project";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import { useNavigate } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { useSetService } from "~/features/factory";
import { useRuns } from "~/features/runs";
import { ScheduleTab, useWatchedChecks } from "~/features/schedule";
import { useTasks } from "~/features/tasks";
import { attention, working } from "~/utils/attention";
import { AutonomyCard } from "../components/autonomy-card";
import { ConfigTab } from "../components/config-tab";
import { FolderPickerDialog } from "../components/folder-picker-dialog";
import { GateTab } from "../components/gate-tab";
import { ProjectHeader } from "../components/project-header";
import { ProjectOverview } from "../components/project-overview";
import { ProjectTabs } from "../components/project-tabs";
import { RemoveProjectDialog } from "../components/remove-project-dialog";
import { RescanDialog } from "../components/rescan-dialog";
import { useRemoveProject } from "../mutations/use-remove-project";
import { useRunGate } from "../mutations/use-run-gate";
import { useScanRepository } from "../mutations/use-scan-repository";
import { useUpdateProject } from "../mutations/use-update-project";
import { useActivity } from "../queries/use-activity";
import { useGateRuns } from "../queries/use-gate-runs";
import { useWatchedProject } from "../queries/use-project";
import { useRepositoryDetails } from "../queries/use-repository-details";
import { type ProjectTab, parseProjectTab } from "../utils/project-tab";
import { scheduleMark } from "../utils/schedule-mark";
import { useLastSignal } from "../utils/use-last-signal";

type ProjectPageProps = {
  projectId: string;
  tab: ProjectTab;
  onTabChange(tab: ProjectTab): void;
};

export function ProjectPage({ projectId, tab, onTabChange }: ProjectPageProps) {
  const { t } = useTranslation(["projects", "common"]);
  const { project, latestRun } = useWatchedProject(projectId);
  const gateRuns = useGateRuns(projectId);
  const tasks = useTasks();
  const checks = useWatchedChecks();
  const runs = useRuns();
  const overview = useActivity();
  const details = useRepositoryDetails(project);
  const navigate = useNavigate();
  const [error, setError] = React.useState<string | null>(null);
  const [removing, setRemoving] = React.useState(false);
  const [rescanning, setRescanning] = React.useState(false);
  const menuRef = React.useRef<HTMLButtonElement>(null);
  const [pointing, setPointing] = React.useState(false);
  const pointOpener = React.useRef<HTMLElement | null>(null);
  /** What opened the rescan, where focus goes back to. */
  const rescanOpener = React.useRef<HTMLElement | null>(null);

  function fail(failure: Error): void {
    setError(failure.message);
  }

  const gate = useRunGate(project.id, { onError: fail, onMutate: () => setError(null) });
  const scan = useScanRepository();
  const { start, stop } = useLastSignal();
  const save = useUpdateProject(project.id, { onSaved: () => void toast.success(t("common:savedChanges")) });
  const serve = useSetService(project.id);
  const remove = useRemoveProject(project.id, { onRemoved: () => navigate({ to: "/projects" }) });

  function scanAgain(opener: HTMLElement | null): void {
    rescanOpener.current = opener;
    setRescanning(true);
    scan.mutate({ branch: project.mainBranch, path: project.path, projectId: project.id, signal: start() });
  }

  function pointFolder(opener: HTMLElement): void {
    pointOpener.current = opener;
    setPointing(true);
  }

  /** The switch of the project only: its lines stay as they are. */
  function switchProject(enabled: boolean): void {
    serve.mutate({
      enabled,
      lines: {
        [LineKind.DISCOVERY]: project.lines[LineKind.DISCOVERY].enabled,
        [LineKind.FEATURES]: project.lines[LineKind.FEATURES].enabled,
        [LineKind.MAINTENANCE]: project.lines[LineKind.MAINTENANCE].enabled
      }
    });
  }

  const ownRuns = runs.filter((run) => run.projectId === project.id);
  const ownChecks = checks.filter((check) => check.projectId === project.id);
  const gateRunning = latestRun?.status === GateStatus.RUNNING;
  const missing = project.folderState === FolderState.MISSING;

  return (
    <>
      <ProjectHeader
        checking={gateRunning}
        homepage={details.data?.homepage}
        menuRef={menuRef}
        onRemove={() => {
          remove.reset();
          setRemoving(true);
        }}
        onRescan={() => scanAgain(menuRef.current)}
        onSwitch={switchProject}
        project={project}
        switching={serve.isPending}
      />

      {error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("common:failed")}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Tabs className="gap-8" onValueChange={(next) => onTabChange(parseProjectTab(next))} value={tab}>
        <ProjectTabs gate={latestRun?.status ?? null} schedule={scheduleMark(ownChecks)} />
        {/* The overview of a project that is on lists the missing folder among what needs attention. */}
        {missing && (tab !== "overview" || !project.enabled) ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle className="min-w-0 wrap-anywhere">
              {t("page.noRepository", { path: project.pathLabel })}
            </AlertTitle>
            <AlertDescription>
              <p>{t("attention.noFolderHint")}</p>
              <Button onClick={(event) => pointFolder(event.currentTarget)} size="sm" variant="outline">
                {t("attention.kinds.no-folder.action")}
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        <TabsContent value="overview">
          <ProjectOverview
            activity={overview.projects.find((item) => item.projectId === project.id)}
            checks={ownChecks}
            details={details.data}
            latestRun={latestRun}
            onPointFolder={pointFolder}
            onSwitchOn={() => switchProject(true)}
            project={project}
            reasons={attention({ checks, projects: [project], runs, tasks })[0]?.reasons ?? []}
            switching={serve.isPending}
            tasks={tasks.filter((task) => task.projectId === project.id)}
            weeks={overview.weeks}
            working={working(ownRuns)}
          />
        </TabsContent>
        <TabsContent value="gate">
          <GateTab history={gateRuns} onRun={() => gate.mutate()} project={project} run={latestRun} />
        </TabsContent>
        <TabsContent value="schedule">
          <ScheduleTab checks={ownChecks} project={project} />
        </TabsContent>
        <TabsContent value="config">
          <ConfigTab
            autonomy={<AutonomyCard projectId={project.id} />}
            describedOnGitHub={Boolean(details.data?.description)}
            onRescan={scanAgain}
            onSave={save.mutateAsync}
            project={project}
          />
        </TabsContent>
      </Tabs>

      <FolderPickerDialog
        description={t("folders.pointHint")}
        mode="repository"
        onChoose={({ path }) => save.mutateAsync((current) => ({ ...current, path }))}
        onOpenChange={setPointing}
        open={pointing}
        ownPath={project.path}
        returnFocusRef={pointOpener}
        title={t("folders.point", { name: project.name })}
      />

      {rescanning ? (
        <RescanDialog
          error={scan.error?.message ?? null}
          onClose={() => {
            setRescanning(false);
            /** A scan still under way is stopped, and its failure is no news. */
            stop();
            scan.reset();
          }}
          onSave={save.mutateAsync}
          project={project}
          returnFocusRef={rescanOpener}
          scan={scan.data}
        />
      ) : null}

      <RemoveProjectDialog
        blocked={ownRuns.some((run) => isRunOpen(run.status))}
        error={remove.error?.message ?? null}
        gateRunning={gateRunning}
        name={project.name}
        onOpenChange={setRemoving}
        onRemove={() => remove.mutate()}
        open={removing}
        pending={remove.isPending}
        projectId={project.id}
        returnFocusRef={menuRef}
      />
    </>
  );
}
