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

import { ui } from "~/i18n/index.ts";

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
  const text = ui().projects.new;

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
          <AlertTitle>{text.readFailed}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{text.localTitle}</CardTitle>
            <CardDescription>{text.localHint}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-col gap-4"
              onSubmit={(event) => {
                event.preventDefault();
                void run("scan", () => scanRepository(folder));
              }}
            >
              <TextField
                label={ui().common.path}
                onValueChange={setFolder}
                placeholder={text.pathPlaceholder}
                value={folder}
              />
              <Button className="self-start" disabled={busy !== null} loading={busy === "scan"} type="submit">
                {text.scan}
              </Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{text.githubTitle}</CardTitle>
            <CardDescription>{text.githubHint}</CardDescription>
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
                  label={text.address}
                  onValueChange={setUrl}
                  placeholder={text.addressPlaceholder}
                  value={url}
                />
                <TextField
                  label={text.target}
                  onValueChange={setTarget}
                  placeholder={text.pathPlaceholder}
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
                {text.cloneAndScan}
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
  const text = ui().projects.new;

  /** Saves, then starts the trial run; the project page shows its progress. */
  async function add(input: ProjectInput): Promise<string | null> {
    const [error, project] = await createProject(input);
    if (error) return error.message;
    const [gateError] = await startGateRun(project.id);
    if (gateError) toast.error(gateError.message);
    await navigate({ params: { projectId: project.id }, to: "/projekty/$projectId" });
    return null;
  }

  return (
    <>
      <h1 className="text-heading-h1">{text.title}</h1>
      {scan ? (
        <>
          <p className="text-mute">
            {text.proposal(scan.ref, scan.commit.slice(0, 7))} {scan.remoteUrl ?? text.noOrigin} {text.adjust}
          </p>
          <Button className="self-start" onClick={() => setScan(null)} variant="outline">
            {text.pickAnother}
          </Button>
          <ProjectForm
            initial={scan.input}
            key={`${scan.input.path}:${scan.commit}`}
            onSubmit={add}
            profiles={profiles}
            submitLabel={text.submit}
          />
        </>
      ) : (
        <SourceForm onScanned={setScan} />
      )}
    </>
  );
}
