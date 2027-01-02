import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from "@szum-tech/design-system";
import type { Project } from "@szumworks/shared/schemas/project";
import { LineKind } from "@szumworks/shared/types/project";
import { isRunOpen } from "@szumworks/shared/utils/run-status";
import { Link } from "@tanstack/react-router";
import { FolderGit2Icon, PlusIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { useSetService } from "~/features/factory";
import { useRuns } from "~/features/runs";
import { live, REFRESH_MS } from "~/lib/query-client";
import { ProjectMenu } from "../components/project-menu";
import { ProjectsTable } from "../components/projects-table";
import { RemoveProjectDialog } from "../components/remove-project-dialog";
import { useRemoveProject } from "../mutations/use-remove-project";
import { useActivity } from "../queries/use-activity";
import { useProjects } from "../queries/use-projects";

function AddProjectButton() {
  const { t } = useTranslation("common");
  return (
    <Button asChild>
      <Link to="/projects/new">
        <PlusIcon />
        {t("addProject")}
      </Link>
    </Button>
  );
}

type RowActionsProps = {
  project: Project;
  blocked: boolean;
  gateRunning: boolean;
};

/** The menu of one row, with what it opens. */
function RowActions({ project, blocked, gateRunning }: RowActionsProps) {
  const { t } = useTranslation("projects");
  const [removing, setRemoving] = React.useState(false);
  const menuRef = React.useRef<HTMLButtonElement>(null);
  const serve = useSetService(project.id);
  const remove = useRemoveProject(project.id, { listed: true });

  return (
    <>
      <ProjectMenu
        label={t("menu.labelFor", { name: project.name })}
        menuRef={menuRef}
        onRemove={() => {
          remove.reset();
          setRemoving(true);
        }}
        /** The switch of the project only: its lines stay as they are. */
        onSwitch={(enabled) =>
          serve.mutate({
            enabled,
            lines: {
              [LineKind.DISCOVERY]: project.lines[LineKind.DISCOVERY].enabled,
              [LineKind.FEATURES]: project.lines[LineKind.FEATURES].enabled,
              [LineKind.MAINTENANCE]: project.lines[LineKind.MAINTENANCE].enabled
            }
          })
        }
        project={project}
        switching={serve.isPending}
        variant="ghost"
      />
      <RemoveProjectDialog
        blocked={blocked}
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

export function ProjectsPage() {
  const { t } = useTranslation(["projects", "common"]);
  const overview = useActivity();
  /** A gate that ends changes the status, so the list follows along. */
  const projects = useProjects(live(REFRESH_MS));
  const runs = useRuns();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-heading-h1">{t("common:projects")}</h1>
        {projects.length > 0 ? <AddProjectButton /> : null}
      </div>
      {projects.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderGit2Icon />
            </EmptyMedia>
            <EmptyTitle>{t("common:noProjects")}</EmptyTitle>
            <EmptyDescription>{t("emptyHint")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <AddProjectButton />
          </EmptyContent>
        </Empty>
      ) : (
        <ProjectsTable
          overview={overview}
          projects={projects}
          renderActions={(project) => (
            <RowActions
              blocked={runs.some((run) => run.projectId === project.id && isRunOpen(run.status))}
              gateRunning={overview.projects.some((item) => item.projectId === project.id && item.gateStartedAt)}
              project={project}
            />
          )}
        />
      )}
    </>
  );
}
