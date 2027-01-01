import { Button, toast } from "@szum-tech/design-system";
import type { ProjectDiscovery } from "@szumworks/shared/schemas/improvement";
import { useMutation, useQuery } from "@tanstack/react-query";
import * as React from "react";
import { useTranslation } from "react-i18next";
import { queries, queryClient, unwrap } from "~/api/queries";
import { TextField } from "~/components/ui/text-fields";
import { configureDiscovery } from "~/features/autonomy/api/autonomy";

import { SettingsLoading } from "./settings-loading";
import { SettingsSection } from "./settings-section";

type ProjectNotesProps = {
  name: string;
  discovery: ProjectDiscovery;
  pending: boolean;
  error: string | undefined;
  onSave(notesFolder: string): void;
};

function ProjectNotes({ name, discovery, pending, error, onSave }: ProjectNotesProps) {
  const { t } = useTranslation("settings");
  const [folder, setFolder] = React.useState(discovery.notesFolder);

  return (
    <form
      className="flex flex-col gap-4 py-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSave(folder);
      }}
    >
      <TextField
        description={t("discovery.notesHint")}
        error={error ? { message: error } : undefined}
        label={t("discovery.notes", { project: name })}
        onValueChange={setFolder}
        value={folder}
      />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <span className="text-mute">{t("discovery.done", { done: discovery.done, total: discovery.proposals })}</span>
        <Button disabled={folder === discovery.notesFolder} loading={pending} type="submit" variant="outline">
          {t("discovery.save")}
        </Button>
      </div>
    </form>
  );
}

type DiscoverySettingsProps = {
  projects: ReadonlyArray<ProjectDiscovery>;
  names: Record<string, string>;
  /** The project that is being saved, or was refused. */
  saving: { projectId: string; error: string | undefined; pending: boolean } | null;
  onSave(projectId: string, notesFolder: string): void;
};

export function DiscoverySettingsView({ projects, names, saving, onSave }: DiscoverySettingsProps) {
  const { t } = useTranslation("settings");

  return (
    <SettingsSection hint={t("discovery.hint")} title={t("discovery.title")}>
      {projects.length === 0 ? <p className="text-mute py-4">{t("autonomy.noProjects")}</p> : null}
      {projects.map((project) => {
        const own = saving?.projectId === project.projectId ? saving : null;
        return (
          <ProjectNotes
            discovery={project}
            error={own?.error}
            key={`${project.projectId}:${project.notesFolder}`}
            name={names[project.projectId] ?? project.projectId}
            onSave={(folder) => onSave(project.projectId, folder)}
            pending={own?.pending ?? false}
          />
        );
      })}
    </SettingsSection>
  );
}

export function DiscoverySection() {
  const { t } = useTranslation("settings");
  const { data, error } = useQuery({ ...queries.discovery(), refetchOnMount: "always" });
  const { data: projects } = useQuery({ ...queries.projects(), refetchOnMount: "always" });
  const save = useMutation({
    mutationFn: ({ notesFolder, projectId }: { notesFolder: string; projectId: string }) =>
      unwrap(configureDiscovery(projectId, { notesFolder })),
    onSuccess() {
      toast.success(t("discovery.saved"));
      return queryClient.invalidateQueries({ queryKey: queries.discovery().queryKey });
    }
  });

  return data && projects ? (
    <DiscoverySettingsView
      names={Object.fromEntries(projects.map(({ id, name }) => [id, name]))}
      onSave={(projectId, notesFolder) => save.mutate({ notesFolder, projectId })}
      projects={data}
      saving={
        save.variables
          ? { error: save.error?.message, pending: save.isPending, projectId: save.variables.projectId }
          : null
      }
    />
  ) : (
    <SettingsLoading error={error} failed={t("autonomy.failed")} title={t("discovery.title")} />
  );
}
