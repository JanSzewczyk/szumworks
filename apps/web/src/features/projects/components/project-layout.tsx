import { Alert, AlertDescription, AlertTitle, Tabs, TabsContent, toast } from "@szum-tech/design-system";
import { FolderState, GateStatus } from "@szumworks/shared/types/project";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import { useNavigate } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { useSwitchProject } from "~/features/factory";
import { useRuns } from "~/features/runs";
import { useWatchedChecks } from "~/features/schedule";
import { useRemoveProject } from "../mutations/use-remove-project";
import { useUpdateProject } from "../mutations/use-update-project";
import { useWatchedProject } from "../queries/use-project";
import { useRepositoryDetails } from "../queries/use-repository-details";
import { PROJECT_TABS, type ProjectTab } from "../utils/project-tab";
import { scheduleMark } from "../utils/schedule-mark";
import { useRescan } from "../utils/use-rescan";
import { PointFolderButton } from "./point-folder-button";
import { ProjectHeader } from "./project-header";
import { ProjectTabs } from "./project-tabs";
import { RemoveProjectDialog } from "./remove-project-dialog";
import { RescanDialog } from "./rescan-dialog";

type ProjectLayoutProps = {
  projectId: string;
  /** The tab whose page is shown. */
  tab: ProjectTab;
  onTabChange(tab: ProjectTab): void;
  /** The page of the tab. */
  children: React.ReactNode;
};

/** What every page of a project has above it: the header with its menu, and the tabs. */
export function ProjectLayout({ projectId, tab, onTabChange, children }: ProjectLayoutProps) {
  const { t } = useTranslation(["projects", "common"]);
  const { project, latestRun } = useWatchedProject(projectId);
  const checks = useWatchedChecks();
  const runs = useRuns();
  const details = useRepositoryDetails(project);
  const navigate = useNavigate();
  const [removing, setRemoving] = React.useState(false);
  const menuRef = React.useRef<HTMLButtonElement>(null);
  const serve = useSwitchProject();
  const save = useUpdateProject(project.id, { onSaved: () => void toast.success(t("common:savedChanges")) });
  const remove = useRemoveProject(project.id, { onRemoved: () => navigate({ to: "/projects" }) });
  const { dialog, open: rescanning, rescan } = useRescan(project);

  const gateRunning = latestRun?.status === GateStatus.RUNNING;
  const missing = project.folderState === FolderState.MISSING;

  function changeTab(value: string): void {
    const next = PROJECT_TABS.find((item) => item === value);
    if (next) onTabChange(next);
  }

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
        onRescan={() => rescan(menuRef.current)}
        onSwitch={(enabled) => serve.mutate({ enabled, project })}
        project={project}
        switching={serve.isPending}
      />

      {/* Every tab is a page that loads, so the arrow keys only move between them. */}
      <Tabs activationMode="manual" className="gap-8" onValueChange={changeTab} value={tab}>
        <ProjectTabs
          gate={latestRun?.status ?? null}
          schedule={scheduleMark(checks.filter((check) => check.projectId === project.id))}
        />
        {/* The overview of a project that is on lists the missing folder among what needs attention. */}
        {missing && (tab !== "overview" || !project.enabled) ? (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle className="min-w-0 wrap-anywhere">
              {t("page.noRepository", { path: project.pathLabel })}
            </AlertTitle>
            <AlertDescription>
              <p>{t("attention.noFolderHint")}</p>
              <PointFolderButton project={project} />
            </AlertDescription>
          </Alert>
        ) : null}
        <TabsContent className="flex flex-col gap-8" value={tab}>
          {children}
        </TabsContent>
      </Tabs>

      {rescanning ? <RescanDialog {...dialog} onSave={save.mutateAsync} project={project} /> : null}

      <RemoveProjectDialog
        blocked={runs.some((run) => run.projectId === project.id && isRunOpen(run.status))}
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
