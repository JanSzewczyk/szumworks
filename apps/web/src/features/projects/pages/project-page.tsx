import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  AlertTitle,
  Button,
  toast
} from "@szum-tech/design-system";
import type { Profile } from "@szumworks/shared/schemas/profile";
import { type ProjectDetails, type ProjectInput, ProjectInputSchema } from "@szumworks/shared/schemas/project";
import { FolderState, GateStatus } from "@szumworks/shared/types/project";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CircleAlertIcon, PlayIcon, ScanSearchIcon } from "lucide-react";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { removeProject, scanRepository, startGateRun, updateProject } from "../api/projects";

import { GateRunCard } from "../components/gate-run-card";
import { ProjectForm } from "../components/project-form";
import { StatusBadges } from "../components/status-badges";

type ProjectPageProps = {
  details: ProjectDetails;
  profiles: Array<Profile>;
};

export function ProjectPage({ details, profiles }: ProjectPageProps) {
  const { t } = useTranslation(["projects", "common"]);
  const { project, latestRun } = details;
  const navigate = useNavigate();
  const [error, setError] = React.useState<string | null>(null);
  /**
   * What the form starts from. A new revision remounts it with these values, so that it does not depend on when the
   * router hands over the reloaded project.
   */
  const [form, setForm] = React.useState(() => ({
    input: ProjectInputSchema.parse(project),
    revision: 0,
    scanned: false
  }));
  const running = latestRun?.status === GateStatus.RUNNING;

  function fail(failure: Error): void {
    setError(failure.message);
  }

  const gate = useMutation({
    mutationFn: () => unwrap(startGateRun(project.id)),
    onError: fail,
    onMutate: () => setError(null),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queries.project(project.id).queryKey })
  });

  /** A fresh proposal replaces the form's modules and commands; the name, lines and variables stay. */
  // react-doctor-disable-next-line react-doctor/query-mutation-missing-invalidation -- reads the repository, changes nothing
  const rescan = useMutation({
    mutationFn: () => unwrap(scanRepository(project.path, project.mainBranch)),
    onError: fail,
    onMutate: () => setError(null),
    onSuccess(scan) {
      const { name, lines, enabled, env } = project;
      const input = { ...scan.input, enabled, env: { ...scan.input.env, ...env }, lines, name };
      setForm((current) => ({ input, revision: current.revision + 1, scanned: true }));
    }
  });

  const save = useMutation({
    mutationFn: (input: ProjectInput) => unwrap(updateProject(project.id, input)),
    onSuccess(saved) {
      setForm((current) => ({
        input: ProjectInputSchema.parse(saved),
        revision: current.revision + 1,
        scanned: false
      }));
      toast.success(t("common:savedChanges"));
      /** The list's key also covers this project's details. */
      return queryClient.invalidateQueries({ queryKey: queries.projects().queryKey });
    }
  });

  const remove = useMutation({
    mutationFn: () => unwrap(removeProject(project.id)),
    onError: fail,
    onSuccess() {
      /** Only marked: asking again while this page is still up would ask for a removed project. */
      void queryClient.invalidateQueries({ queryKey: queries.projects().queryKey, refetchType: "none" });
      return navigate({ to: "/projects" });
    }
  });

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-heading-h1">{project.name}</h1>
          <StatusBadges project={project} />
        </div>
        <Button
          disabled={running || project.folderState === FolderState.MISSING}
          loading={running}
          onClick={() => gate.mutate()}
          startIcon={<PlayIcon />}
        >
          {t("page.runGate")}
        </Button>
      </div>

      {project.folderState === FolderState.MISSING ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("page.noRepository", { path: project.path })}</AlertTitle>
          <AlertDescription>{t("page.noRepositoryHint")}</AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("common:failed")}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <GateRunCard modules={project.modules} run={latestRun} />

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-heading-h2">{t("page.settings")}</h2>
          <Button
            disabled={project.folderState === FolderState.MISSING}
            loading={rescan.isPending}
            onClick={() => rescan.mutate()}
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
      </section>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button className="self-start" variant="outline">
            {t("page.remove")}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("page.removeTitle", { name: project.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t("page.removeHint")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => remove.mutate()} variant="error">
              {t("page.remove")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
