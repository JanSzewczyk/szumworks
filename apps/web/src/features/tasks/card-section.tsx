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
import { formatDateTime, type TaskCard } from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { ExternalLinkIcon } from "lucide-react";

import { publishTask } from "~/api/board.ts";
import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { ui } from "~/i18n/index.ts";

type PublishButtonProps = {
  publish: NonNullable<TaskCard["publish"]>;
  loading: boolean;
  onConfirm(): void;
};

/** Shows exactly what becomes public before it does. */
function PublishButton({ publish, loading, onConfirm }: PublishButtonProps) {
  const text = ui().board;

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button className="self-start" loading={loading} variant="outline">
          {text.turnIntoIssue}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{text.publishTitle(publish.repository)}</AlertDialogTitle>
          <AlertDialogDescription>{text.publishHint}</AlertDialogDescription>
        </AlertDialogHeader>
        <pre className="text-body-sm bg-muted max-h-64 overflow-auto rounded p-3 wrap-anywhere whitespace-pre-wrap">
          {`${publish.title}\n\n${publish.body}`}
        </pre>
        <AlertDialogFooter>
          <AlertDialogCancel>{ui().common.cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{text.publish}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type CardSectionProps = {
  taskId: string;
  card: TaskCard;
};

/** What a task's card on GitHub is, and what has happened to the task. */
export function CardSection({ taskId, card }: CardSectionProps) {
  const text = ui().board;
  const publish = useMutation({
    mutationFn: ({ title, body }: NonNullable<TaskCard["publish"]>) => unwrap(publishTask(taskId, { body, title })),
    /** The text may have changed: the dialog has to show the current one. */
    onError(error) {
      toast.error(error.message);
      return queryClient.invalidateQueries({ queryKey: queries.taskCard(taskId).queryKey });
    },
    onSuccess(next) {
      toast.success(text.issueCreated);
      queryClient.setQueryData(queries.taskCard(taskId).queryKey, next);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.board().queryKey }),
        queryClient.invalidateQueries({ queryKey: queries.tasks().queryKey })
      ]);
    }
  });

  return (
    <div className="flex flex-col gap-2">
      {card.kind === "draft" ? <p className="text-body-sm">{text.draft}</p> : null}
      {card.issueUrl ? (
        <a
          className="text-body-sm text-primary-text inline-flex items-center gap-1 underline"
          href={card.issueUrl}
          rel="noreferrer"
          target="_blank"
        >
          {text.issueLink}
          <ExternalLinkIcon className="size-4" />
        </a>
      ) : null}
      {card.publish ? (
        <PublishButton
          loading={publish.isPending}
          onConfirm={() => card.publish && publish.mutate(card.publish)}
          publish={card.publish}
        />
      ) : null}
      {card.history.length > 0 ? (
        <>
          <h3 className="text-heading-h4">{text.history}</h3>
          <ul className="text-body-sm flex flex-col gap-1 wrap-anywhere">
            {card.history.map((entry) => (
              <li key={`${entry.at}-${entry.text}`}>
                <span className="text-mute">{formatDateTime(entry.at, "short")}</span> {entry.text}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
