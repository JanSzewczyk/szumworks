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
  Button
} from "@szum-tech/design-system";
import {
  FolderState,
  GateStatus,
  type Profile,
  type ProjectDetails,
  type ProjectInput,
  ProjectInputSchema
} from "@szumworks/shared";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { CircleAlertIcon, PlayIcon, ScanSearchIcon } from "lucide-react";
import * as React from "react";

import { removeProject, scanRepository, startGateRun, updateProject } from "~/api/projects.ts";

import { GateRunCard } from "./gate-run-card.tsx";
import { ProjectForm } from "./project-form.tsx";
import { StatusBadges } from "./status-badges.tsx";

const POLL_MS = 1500;

type ProjectPageProps = {
  details: ProjectDetails;
  profiles: Array<Profile>;
};

export function ProjectPage({ details, profiles }: ProjectPageProps) {
  const { project, latestRun } = details;
  const router = useRouter();
  const navigate = useNavigate();
  const [error, setError] = React.useState<string | null>(null);
  const [scanned, setScanned] = React.useState<{ input: ProjectInput; revision: string } | null>(null);
  const [scanning, setScanning] = React.useState(false);
  const running = latestRun?.status === GateStatus.RUNNING;

  React.useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void router.invalidate(), POLL_MS);
    return () => clearInterval(timer);
  }, [running, router]);

  async function runGate(): Promise<void> {
    setError(null);
    const [startError] = await startGateRun(project.id);
    if (startError) setError(startError.message);
    await router.invalidate();
  }

  /** A fresh proposal replaces the form's modules and commands; lines and the name stay. */
  async function rescan(): Promise<void> {
    setError(null);
    setScanning(true);
    const [scanError, scan] = await scanRepository(project.path, project.mainBranch);
    setScanning(false);
    if (scanError) {
      setError(scanError.message);
      return;
    }
    const { name, lines, enabled } = project;
    setScanned({ input: { ...scan.input, name, lines, enabled }, revision: `${scan.ref}@${scan.commit}` });
  }

  async function save(input: ProjectInput): Promise<string | null> {
    const [saveError] = await updateProject(project.id, input);
    if (saveError) return saveError.message;
    setScanned(null);
    await router.invalidate();
    return null;
  }

  async function remove(): Promise<void> {
    const [removeError] = await removeProject(project.id);
    if (removeError) setError(removeError.message);
    else await navigate({ to: "/projekty" });
  }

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
          onClick={() => void runGate()}
          startIcon={<PlayIcon />}
        >
          Uruchom bramkę na próbę
        </Button>
      </div>

      {project.folderState === FolderState.MISSING ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Nie ma repozytorium w {project.path}</AlertTitle>
          <AlertDescription>
            Wskaż nowy folder w polu „Folder” i zapisz. Ustawienia projektu zostaną zachowane.
          </AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Nie udało się</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <GateRunCard modules={project.modules} run={latestRun} />

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-heading-h2">Ustawienia projektu</h2>
          <Button
            disabled={project.folderState === FolderState.MISSING}
            loading={scanning}
            onClick={() => void rescan()}
            startIcon={<ScanSearchIcon />}
            variant="outline"
          >
            Skanuj ponownie
          </Button>
        </div>
        {scanned ? <p className="text-mute">Formularz pokazuje nowy skan. Zapisz, aby go przyjąć.</p> : null}
        <ProjectForm
          initial={scanned?.input ?? ProjectInputSchema.parse(project)}
          key={`${project.id}:${scanned?.revision ?? ""}`}
          onSubmit={save}
          profiles={profiles}
          submitLabel="Zapisz zmiany"
        />
      </section>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button className="self-start" variant="outline">
            Usuń projekt
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Usunąć {project.name} z Szumworks?</AlertDialogTitle>
            <AlertDialogDescription>
              Znikną ustawienia projektu i historia bramki. Repozytorium na dysku zostanie bez zmian.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anuluj</AlertDialogCancel>
            <AlertDialogAction onClick={() => void remove()} variant="error">
              Usuń projekt
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
