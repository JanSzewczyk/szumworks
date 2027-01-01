import { Alert, AlertDescription, AlertTitle, Button, toast } from "@szum-tech/design-system";
import { type BoardStatus, formatClockTime, type Result } from "@szumworks/shared";
import { useMutation } from "@tanstack/react-query";
import { CircleAlertIcon, ExternalLinkIcon, RefreshCwIcon } from "lucide-react";

import { connectBoard, syncBoard } from "~/api/board.ts";
import { queries, queryClient, unwrap } from "~/api/queries.ts";
import { ui } from "~/i18n/index.ts";

/** The state of the GitHub board above the tasks, with what can be done about it. */
export function BoardBar({ board }: { board: BoardStatus }) {
  const text = ui().board;
  const run = useMutation({
    mutationFn: (action: () => Promise<Result<BoardStatus>>) => unwrap(action()),
    onError: (error) => toast.error(error.message),
    /** A sync moves tasks too, also when it fails half way. */
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queries.board().queryKey }),
        queryClient.invalidateQueries({ queryKey: queries.tasks().queryKey })
      ])
  });

  if (!board.connected) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Button loading={run.isPending} onClick={() => run.mutate(connectBoard)} variant="outline">
          {text.create}
        </Button>
        <span className="text-body-sm text-mute">{text.createHint}</span>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {board.url ? (
          <Button asChild variant="outline">
            <a href={board.url} rel="noreferrer" target="_blank">
              {text.open}
              <ExternalLinkIcon />
            </a>
          </Button>
        ) : null}
        <Button loading={run.isPending} onClick={() => run.mutate(syncBoard)} variant="ghost">
          <RefreshCwIcon />
          {text.sync}
        </Button>
        <span className="text-body-sm text-mute">
          {board.lastSyncAt ? text.lastSync(formatClockTime(board.lastSyncAt)) : text.neverSynced}
          {board.unassigned > 0 ? text.unassigned(board.unassigned) : ""}
        </span>
      </div>
      {board.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{text.syncFailed}</AlertTitle>
          <AlertDescription>{board.error}</AlertDescription>
        </Alert>
      ) : null}
    </>
  );
}
