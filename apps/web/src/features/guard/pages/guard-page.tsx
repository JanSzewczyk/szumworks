import type { Check } from "@szumworks/shared/schemas/check";
import type { Project } from "@szumworks/shared/schemas/project";
import { ShieldCheckIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { AgentHeader } from "~/components/ui/agent-header";
import { BuiltInTabs } from "~/components/ui/built-in-tabs";
import { useProjects } from "~/features/projects";
import { useWatchedChecks } from "~/features/schedule";
import { live, REFRESH_MS } from "~/lib/query-client";
import type { BuiltInTab } from "~/utils/built-in-tab";
import { useNow } from "~/utils/use-now";
import { GuardOverview } from "../components/guard-overview";
import { GuardProjectDialog } from "../components/guard-project-dialog";
import { GuardProjects } from "../components/guard-projects";
import { useSaveGuardProject } from "../mutations/use-save-guard-project";
import { useSwitchGuard } from "../mutations/use-switch-guard";

type ProjectDialogProps = {
  project: Project;
  checks: Array<Check>;
  onClose(): void;
};

function ProjectDialog({ project, ...props }: ProjectDialogProps) {
  const save = useSaveGuardProject(project.id);

  return <GuardProjectDialog {...props} onSave={save.mutateAsync} project={project} />;
}

type GuardPageProps = {
  tab: BuiltInTab;
  onTabChange(tab: BuiltInTab): void;
  /** The project whose dialog is open. */
  projectId?: string | undefined;
  onProjectClose(): void;
};

export function GuardPage({ tab, onTabChange, projectId, onProjectClose }: GuardPageProps) {
  const { t } = useTranslation("guard");
  const checks = useWatchedChecks();
  const projects = useProjects(live(REFRESH_MS));
  const now = useNow(false);
  const toggle = useSwitchGuard();
  const project = projects.find((item) => item.id === projectId);

  return (
    <>
      <AgentHeader hint={t("hint")} icon={ShieldCheckIcon} isBuiltIn title={t("title")} />
      <BuiltInTabs
        config={
          <GuardProjects
            checks={checks}
            onSwitch={({ id }, enabled) => toggle.mutate({ enabled, projectId: id })}
            projects={projects}
            switchingId={toggle.isPending ? toggle.variables.projectId : null}
          />
        }
        onTabChange={onTabChange}
        overview={<GuardOverview checks={checks} now={now} projects={projects} />}
        tab={tab}
      />
      {project ? (
        <ProjectDialog
          checks={checks.filter((check) => check.projectId === project.id)}
          key={project.id}
          onClose={onProjectClose}
          project={project}
        />
      ) : null}
    </>
  );
}
