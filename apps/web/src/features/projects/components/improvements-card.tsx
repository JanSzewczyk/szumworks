import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, toast } from "@szum-tech/design-system";
import type { ProjectDiscovery } from "@szumworks/shared/schemas/improvement";
import * as React from "react";
import { useTranslation } from "react-i18next";

import { TextField } from "~/components/ui/text-fields";
import { useConfigureDiscovery, useDiscovery } from "~/features/autonomy";
import { CardLoading } from "./card-loading";

type ProjectNotesProps = {
  discovery: ProjectDiscovery;
  pending: boolean;
  /** Why the server refused the folder. */
  error: string | undefined;
  onSave(notesFolder: string): void;
};

/** The folder of notes that the search for improvements may read. */
export function ProjectNotes({ discovery, pending, error, onSave }: ProjectNotesProps) {
  const { t } = useTranslation("projects");
  const [folder, setFolder] = React.useState(discovery.notesFolder);

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSave(folder);
      }}
    >
      <TextField
        description={t("improvements.notesHint")}
        error={error ? { message: error } : undefined}
        label={t("improvements.notes")}
        onValueChange={setFolder}
        value={folder}
      />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <span className="text-mute">
          {t("improvements.done", { done: discovery.done, total: discovery.proposals })}
        </span>
        <Button disabled={folder === discovery.notesFolder} loading={pending} type="submit" variant="outline">
          {t("improvements.save")}
        </Button>
      </div>
    </form>
  );
}

export function ImprovementsCard({ projectId }: { projectId: string }) {
  const { t } = useTranslation("projects");
  const { data, error } = useDiscovery();
  const save = useConfigureDiscovery({ onSaved: () => void toast.success(t("improvements.saved")) });
  const own = data?.find((item) => item.projectId === projectId);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("improvements.title")}</CardTitle>
        <CardDescription>{t("improvements.about")}</CardDescription>
      </CardHeader>
      <CardContent>
        {own ? (
          <ProjectNotes
            discovery={own}
            error={save.error?.message}
            /** A saved folder is shown as the server keeps it. */
            key={own.notesFolder}
            onSave={(notesFolder) => save.mutate({ notesFolder, projectId })}
            pending={save.isPending}
          />
        ) : (
          <CardLoading error={error} failed={t("improvements.failed")} />
        )}
      </CardContent>
    </Card>
  );
}
