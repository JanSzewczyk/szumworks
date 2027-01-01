import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FieldGroup,
  toast
} from "@szum-tech/design-system";
import {
  CloneRequestSchema,
  type Profile,
  type ProjectInput,
  ScanRequestSchema,
  type ScanResult
} from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { useForm } from "react-hook-form";

import { cloneRepository, createProject, scanRepository, startGateRun } from "~/api/projects.ts";
import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { FormTextField } from "~/components/form-fields.tsx";
import { SaveError } from "~/components/save-error.tsx";

import { ui } from "~/i18n/index.ts";

import { ProjectForm } from "./project-form.tsx";

type SourceFormProps = {
  onScanned(scan: ScanResult): void;
};

/** Either a folder on disk or a GitHub repository to clone into a new folder. */
function SourceForm({ onScanned }: SourceFormProps) {
  const local = useForm({ defaultValues: { path: "" }, resolver: zodResolver(ScanRequestSchema) });
  const github = useForm({ defaultValues: { targetPath: "", url: "" }, resolver: zodResolver(CloneRequestSchema) });
  /** Reading a repository changes nothing on the server. */
  // react-doctor-disable-next-line react-doctor/query-mutation-missing-invalidation -- reads a folder, changes nothing
  const scan = useMutation({
    mutationFn: ({ path }: { path: string }) => unwrap(scanRepository(path)),
    onSuccess: onScanned
  });
  // react-doctor-disable-next-line react-doctor/query-mutation-missing-invalidation -- writes a folder no query reads
  const clone = useMutation({
    mutationFn: ({ url, targetPath }: { url: string; targetPath: string }) => unwrap(cloneRepository(url, targetPath)),
    onSuccess: onScanned
  });
  const busy = scan.isPending || clone.isPending;
  const text = ui().projects.new;

  return (
    <div className="flex flex-col gap-4">
      <SaveError messages={[scan.error?.message, clone.error?.message]} title={text.readFailed} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{text.localTitle}</CardTitle>
            <CardDescription>{text.localHint}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-col gap-4"
              noValidate
              onSubmit={(event) =>
                void local.handleSubmit((values) => {
                  clone.reset();
                  scan.mutate(values);
                })(event)
              }
            >
              <FormTextField
                control={local.control}
                label={ui().common.path}
                name="path"
                placeholder={text.pathPlaceholder}
              />
              <Button className="self-start" disabled={busy} loading={scan.isPending} type="submit">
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
              noValidate
              onSubmit={(event) =>
                void github.handleSubmit((values) => {
                  scan.reset();
                  clone.mutate(values);
                })(event)
              }
            >
              <FieldGroup>
                <FormTextField
                  control={github.control}
                  label={text.address}
                  name="url"
                  placeholder={text.addressPlaceholder}
                />
                <FormTextField
                  control={github.control}
                  label={text.target}
                  name="targetPath"
                  placeholder={text.pathPlaceholder}
                />
              </FieldGroup>
              <Button className="self-start" disabled={busy} loading={clone.isPending} type="submit" variant="outline">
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
  const add = useMutation({
    async mutationFn(input: ProjectInput) {
      const project = await unwrap(createProject(input));
      const [gateError] = await startGateRun(project.id);
      if (gateError) toast.error(gateError.message);
      return project;
    },
    onSuccess(project) {
      void queryClient.invalidateQueries({ queryKey: queries.projects().queryKey, refetchType: "none" });
      return navigate({ params: { projectId: project.id }, to: "/projects/$projectId" });
    }
  });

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
            onSubmit={add.mutateAsync}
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
