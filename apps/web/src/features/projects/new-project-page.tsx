import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FieldGroup,
  toast
} from "@szum-tech/design-system";
import type { Profile, ProjectInput, Result, ScanResult } from "@szumworks/shared";
import { useNavigate } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";
import * as React from "react";

import { cloneRepository, createProject, scanRepository, startGateRun } from "~/api/projects.ts";
import { TextField } from "~/components/text-fields.tsx";

import { ProjectForm } from "./project-form.tsx";

type SourceFormProps = {
  onScanned(scan: ScanResult): void;
};

/** Either a folder on disk or a GitHub repository to clone into a new folder. */
function SourceForm({ onScanned }: SourceFormProps) {
  const [folder, setFolder] = React.useState("");
  const [url, setUrl] = React.useState("");
  const [target, setTarget] = React.useState("");
  const [busy, setBusy] = React.useState<"scan" | "clone" | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function run(kind: "scan" | "clone", action: () => Promise<Result<ScanResult>>): Promise<void> {
    setBusy(kind);
    setError(null);
    const [scanError, scan] = await action();
    setBusy(null);
    if (scanError) setError(scanError.message);
    else onScanned(scan);
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Nie udało się odczytać repozytorium</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Folder na dysku</CardTitle>
            <CardDescription>Skan tylko czyta gałąź główną repozytorium.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                void run("scan", () => scanRepository(folder));
              }}
            >
              <TextField label="Ścieżka" onValueChange={setFolder} placeholder="~/Projekty/nazwa" value={folder} />
              <Button className="self-start" disabled={busy !== null} loading={busy === "scan"} type="submit">
                Skanuj
              </Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Repozytorium z GitHuba</CardTitle>
            <CardDescription>Klon powstaje w nowym folderze; istniejący nie zostanie nadpisany.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                void run("clone", () => cloneRepository(url, target));
              }}
            >
              <FieldGroup>
                <TextField
                  label="Adres"
                  onValueChange={setUrl}
                  placeholder="https://github.com/wlasciciel/nazwa"
                  value={url}
                />
                <TextField
                  label="Folder docelowy"
                  onValueChange={setTarget}
                  placeholder="~/Projekty/nazwa"
                  value={target}
                />
              </FieldGroup>
              <Button
                className="self-start"
                disabled={busy !== null}
                loading={busy === "clone"}
                type="submit"
                variant="outline"
              >
                Sklonuj i skanuj
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

type NewProjectPageProps = {
  profiles: Array<Profile>;
};

export function NewProjectPage({ profiles }: NewProjectPageProps) {
  const [scan, setScan] = React.useState<ScanResult | null>(null);
  const navigate = useNavigate();

  /** Saves, then starts the trial run; the project page shows its progress. */
  async function add(input: ProjectInput): Promise<string | null> {
    const [error, project] = await createProject(input);
    if (error) return error.message;
    const [gateError] = await startGateRun(project.id);
    if (gateError) toast.error(gateError.message);
    await navigate({ to: "/projekty/$projectId", params: { projectId: project.id } });
    return null;
  }

  return (
    <>
      <h1 className="text-heading-h1">Nowy projekt</h1>
      {scan ? (
        <>
          <p className="text-mute">
            Propozycja z {scan.ref} ({scan.commit.slice(0, 7)}). {scan.remoteUrl ?? "Repozytorium nie ma origin."}{" "}
            Popraw, co trzeba.
          </p>
          <Button className="self-start" onClick={() => setScan(null)} variant="outline">
            Wybierz inne repozytorium
          </Button>
          <ProjectForm
            initial={scan.input}
            key={`${scan.input.path}:${scan.commit}`}
            onSubmit={add}
            profiles={profiles}
            submitLabel="Zapisz i uruchom bramkę"
          />
        </>
      ) : (
        <SourceForm onScanned={setScan} />
      )}
    </>
  );
}
