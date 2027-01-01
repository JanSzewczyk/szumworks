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
  /**
   * What the form starts from. A new revision remounts it with these values, so that it does not depend on when the
   * router hands over the reloaded project.
   */
  const [form, setForm] = React.useState(() => ({
    input: ProjectInputSchema.parse(project),
    revision: 0,
    scanned: false
  }));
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

  /** A fresh proposal replaces the form's modules and commands; the name, lines and variables stay. */
  async function rescan(): Promise<void> {
    setError(null);
    setScanning(true);
    const [scanError, scan] = await scanRepository(project.path, project.mainBranch);
    setScanning(false);
    if (scanError) {
      setError(scanError.message);
      return;
    }
    const { name, lines, enabled, env } = project;
    const input = { ...scan.input, enabled, env: { ...scan.input.env, ...env }, lines, name };
    setForm((current) => ({ input, revision: current.revision + 1, scanned: true }));
  }

  async function save(input: ProjectInput): Promise<string | null> {
    const [saveError, saved] = await updateProject(project.id, input);
    if (saveError) return saveError.message;
    setForm((current) => ({ input: ProjectInputSchema.parse(saved), revision: current.revision + 1, scanned: false }));
    toast.success("Zapisano zmiany");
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
        {form.scanned ? <p className="text-mute">Formularz pokazuje nowy skan. Zapisz, aby go przyjąć.</p> : null}
        <ProjectForm
          initial={form.input}
          key={form.revision}
          onSubmit={save}
          profiles={profiles}
          submitLabel="Zapisz zmiany"
          submitVariant="outline"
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
              Znikną ustawienia projektu, jego zespół, zadania, ustawienia Strażnika i historia bramki. Repozytorium na
              dysku zostanie bez zmian.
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
