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
import type { Profile } from "@szumworks/shared/schemas/profile";
import {
  CloneRequestSchema,
  type ProjectInput,
  ScanRequestSchema,
  type ScanResult
} from "@szumworks/shared/schemas/project";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import * as React from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { FormTextField } from "~/components/ui/form-fields";
import { SaveError } from "~/components/ui/save-error";
import { cloneRepository, createProject, scanRepository, startGateRun } from "../api/projects";

import { ProjectForm } from "../components/project-form";

type SourceFormProps = {
  onScanned(scan: ScanResult): void;
};

/** Either a folder on disk or a GitHub repository to clone into a new folder. */
function SourceForm({ onScanned }: SourceFormProps) {
  const { t } = useTranslation(["projects", "common"]);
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

  return (
    <div className="flex flex-col gap-4">
      <SaveError messages={[scan.error?.message, clone.error?.message]} title={t("new.readFailed")} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("new.localTitle")}</CardTitle>
            <CardDescription>{t("new.localHint")}</CardDescription>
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
                label={t("common:path")}
                name="path"
                placeholder={t("new.pathPlaceholder")}
              />
              <Button className="self-start" disabled={busy} loading={scan.isPending} type="submit">
                {t("new.scan")}
              </Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("new.githubTitle")}</CardTitle>
            <CardDescription>{t("new.githubHint")}</CardDescription>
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
                  label={t("new.address")}
                  name="url"
                  placeholder={t("new.addressPlaceholder")}
                />
                <FormTextField
                  control={github.control}
                  label={t("new.target")}
                  name="targetPath"
                  placeholder={t("new.pathPlaceholder")}
                />
              </FieldGroup>
              <Button className="self-start" disabled={busy} loading={clone.isPending} type="submit" variant="outline">
                {t("new.cloneAndScan")}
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
  const { t } = useTranslation("projects");
  const [scan, setScan] = React.useState<ScanResult | null>(null);
  const navigate = useNavigate();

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
      <h1 className="text-heading-h1">{t("new.title")}</h1>
      {scan ? (
        <>
          <p className="text-mute">
            {t("new.proposal", { commit: scan.commit.slice(0, 7), ref: scan.ref })}{" "}
            {scan.remoteUrl ?? t("new.noOrigin")} {t("new.adjust")}
          </p>
          <Button className="self-start" onClick={() => setScan(null)} variant="outline">
            {t("new.pickAnother")}
          </Button>
          <ProjectForm
            initial={scan.input}
            key={`${scan.input.path}:${scan.commit}`}
            onSubmit={add.mutateAsync}
            profiles={profiles}
            submitLabel={t("new.submit")}
          />
        </>
      ) : (
        <SourceForm onScanned={setScan} />
      )}
    </>
  );
}
