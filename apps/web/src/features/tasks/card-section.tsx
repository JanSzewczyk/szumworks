import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  toast
} from "@szum-tech/design-system";
import type { TaskCard } from "@szumworks/shared";
import { useRouter } from "@tanstack/react-router";
import { ExternalLinkIcon } from "lucide-react";
import * as React from "react";

import { getTaskCard, publishTask } from "~/api/board.ts";

type PublishButtonProps = {
  publish: NonNullable<TaskCard["publish"]>;
  loading: boolean;
  onConfirm(): void;
};

/** Shows exactly what becomes public before it does. */
function PublishButton({ publish, loading, onConfirm }: PublishButtonProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button className="self-start" loading={loading} variant="outline">
          Zamień na issue
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Opublikować w {publish.repository}?</AlertDialogTitle>
          <AlertDialogDescription>
            Jeśli repozytorium jest publiczne, ten tekst zobaczy każdy. To zapisana wersja zadania.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <pre className="text-body-sm bg-muted max-h-64 overflow-auto rounded p-3 wrap-anywhere whitespace-pre-wrap">
          {`${publish.title}\n\n${publish.body}`}
        </pre>
        <AlertDialogFooter>
          <AlertDialogCancel>Anuluj</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Opublikuj</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type CardSectionProps = {
  taskId: string;
  card: TaskCard;
  /** The card as it is after publishing, or after a refusal. */
  onPublished(card: TaskCard): void;
};

/** What a task's card on GitHub is, and what has happened to the task. */
export function CardSection({ taskId, card, onPublished }: CardSectionProps) {
  const router = useRouter();
  const [publishing, setPublishing] = React.useState(false);

  async function publish({ title, body }: NonNullable<TaskCard["publish"]>): Promise<void> {
    setPublishing(true);
    const [error, next] = await publishTask(taskId, { body, title });
    if (error) {
      toast.error(error.message);
      /** The text may have changed: the dialog has to show the current one. */
      const [readError, current] = await getTaskCard(taskId);
      if (!readError) onPublished(current);
      setPublishing(false);
      return;
    }
    setPublishing(false);
    toast.success("Utworzono issue");
    onPublished(next);
    await router.invalidate();
  }

  return (
    <div className="flex flex-col gap-2">
      {card.kind === "draft" ? <p className="text-body-sm">Na tablicy jako szkic, widoczny tylko dla Ciebie.</p> : null}
      {card.issueUrl ? (
        <a
          className="text-body-sm text-primary-text inline-flex items-center gap-1 underline"
          href={card.issueUrl}
          rel="noreferrer"
          target="_blank"
        >
          Issue na GitHubie: zmiany tekstu są publiczne
          <ExternalLinkIcon className="size-4" />
        </a>
      ) : null}
      {card.publish ? (
        <PublishButton
          loading={publishing}
          onConfirm={() => card.publish && void publish(card.publish)}
          publish={card.publish}
        />
      ) : null}
      {card.history.length > 0 ? (
        <>
          <h3 className="text-heading-h4">Historia</h3>
          <ul className="text-body-sm flex flex-col gap-1 wrap-anywhere">
            {card.history.map((entry) => (
              <li key={`${entry.at}-${entry.text}`}>
                <span className="text-mute">{new Date(entry.at).toLocaleString("pl-PL")}</span> {entry.text}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
