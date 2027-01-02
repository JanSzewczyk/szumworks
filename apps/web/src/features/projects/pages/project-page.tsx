import { Alert, AlertDescription, AlertTitle, Button, Tabs, TabsContent, toast } from "@szum-tech/design-system";
import { type Project, ProjectInputSchema } from "@szumworks/shared/schemas/project";
import { FolderState, GateStatus, LineKind } from "@szumworks/shared/types/project";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import { useNavigate } from "@tanstack/react-router";
import { CircleAlertIcon, ScanSearchIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { useSetService } from "~/features/factory";
import { useRuns } from "~/features/runs";
import { ScheduleTab, useWatchedChecks } from "~/features/schedule";
import { useTasks } from "~/features/tasks";
import { attention, working } from "~/utils/attention";
import { GateTab } from "../components/gate-tab";
import { ProjectForm } from "../components/project-form";
import { ProjectHeader } from "../components/project-header";
import { ProjectOverview } from "../components/project-overview";
import { ProjectTabs } from "../components/project-tabs";
import { RemoveProjectDialog } from "../components/remove-project-dialog";
import { useRemoveProject } from "../mutations/use-remove-project";
import { useRunGate } from "../mutations/use-run-gate";
import { useScanRepository } from "../mutations/use-scan-repository";
import { useUpdateProject } from "../mutations/use-update-project";
import { useGateRuns } from "../queries/use-gate-runs";
import { useProfiles } from "../queries/use-profiles";
import { useWatchedProject } from "../queries/use-project";
import { type ProjectTab, parseProjectTab } from "../utils/project-tab";
import { rescanInput } from "../utils/rescan";
import { scheduleMark } from "../utils/schedule-mark";

type ProjectPageProps = {
  projectId: string;
  tab: ProjectTab;
  onTabChange(tab: ProjectTab): void;
};

export function ProjectPage({ projectId, tab, onTabChange }: ProjectPageProps) {
  const { t } = useTranslation(["projects", "common"]);
  const { project, latestRun } = useWatchedProject(projectId);
  const gateRuns = useGateRuns(projectId);
  const profiles = useProfiles();
  const tasks = useTasks();
  const checks = useWatchedChecks();
  const runs = useRuns();
  const navigate = useNavigate();
  const [error, setError] = React.useState<string | null>(null);
  const [removing, setRemoving] = React.useState(false);
  const menuRef = React.useRef<HTMLButtonElement>(null);
  /**
   * What the form starts from. A new revision remounts it with these values, so that it does not depend on when the
   * router hands over the reloaded project.
   */
  const [form, setForm] = React.useState(() => ({
    input: ProjectInputSchema.parse(project),
    revision: 0,
    scanned: false
  }));

  /** Otherwise the form would keep the old values and the next save would write them back. */
  function resetForm(saved: Project): void {
    setForm((current) => ({
      input: ProjectInputSchema.parse(saved),
      revision: current.revision + 1,
      scanned: false
    }));
  }

  function fail(failure: Error): void {
    setError(failure.message);
  }

  const gate = useRunGate(project.id, { onError: fail, onMutate: () => setError(null) });

  /** A fresh proposal replaces the form's modules and their commands; see `rescanInput` for what stays. */
  const rescan = useScanRepository({
    onError: fail,
    onMutate: () => setError(null),
    onSuccess(scan) {
      const input = rescanInput(project, scan.input);
      setForm((current) => ({ input, revision: current.revision + 1, scanned: true }));
    }
  });

  const save = useUpdateProject(project.id, {
    onSaved(saved) {
      resetForm(saved);
      toast.success(t("common:savedChanges"));
    }
  });

  const serve = useSetService(project.id, { onSaved: resetForm });
  const remove = useRemoveProject(project.id, { onRemoved: () => navigate({ to: "/projects" }) });

  function scanAgain(): void {
    onTabChange("config");
    rescan.mutate({ branch: project.mainBranch, path: project.path });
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
        menuRef={menuRef}
        onRemove={() => {
          remove.reset();
          setRemoving(true);
        }}
        onRescan={scanAgain}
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
            <AlertTitle>{t("page.noRepository", { path: project.path })}</AlertTitle>
            <AlertDescription>{t("page.noRepositoryHint")}</AlertDescription>
          </Alert>
        ) : null}
        <TabsContent value="overview">
          <ProjectOverview
            checks={ownChecks}
            latestRun={latestRun}
            onSwitchOn={() => switchProject(true)}
            project={project}
            reasons={attention({ checks, projects: [project], runs, tasks })[0]?.reasons ?? []}
            switching={serve.isPending}
            tasks={tasks.filter((task) => task.projectId === project.id)}
            working={working(ownRuns)}
          />
        </TabsContent>
        <TabsContent value="gate">
          <GateTab history={gateRuns} onRun={() => gate.mutate()} project={project} run={latestRun} />
        </TabsContent>
        <TabsContent value="schedule">
          <ScheduleTab checks={ownChecks} project={project} />
        </TabsContent>
        {/* Stays mounted, so that switching tabs does not drop what was typed into the form. */}
        <TabsContent className="flex flex-col gap-4 data-[state=inactive]:hidden" forceMount value="config">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-heading-h2">{t("page.settings")}</h2>
            <Button
              disabled={missing}
              loading={rescan.isPending}
              onClick={scanAgain}
              startIcon={<ScanSearchIcon />}
              variant="outline"
            >
              {t("page.rescan")}
            </Button>
          </div>
          {form.scanned ? <p className="text-mute">{t("page.rescanned")}</p> : null}
          <ProjectForm
            initial={form.input}
            key={form.revision}
            onSubmit={save.mutateAsync}
            profiles={profiles}
            submitLabel={t("common:saveChanges")}
            submitVariant="outline"
          />
        </TabsContent>
      </Tabs>

      <RemoveProjectDialog
        blocked={ownRuns.some((run) => isRunOpen(run.status))}
        error={remove.error?.message ?? null}
        gateRunning={gateRunning}
        name={project.name}
        onOpenChange={setRemoving}
        onRemove={() => remove.mutate()}
        open={removing}
        pending={remove.isPending}
        returnFocusRef={menuRef}
      />
    </>
  );
}
