import { Alert, AlertDescription, AlertTitle, Button, toast } from "@szum-tech/design-system";
import { formatClockTime } from "@szumworks/shared/i18n/language";
import type { Result } from "@szumworks/shared/lib/service-error";
import type { BoardStatus } from "@szumworks/shared/schemas/board";
import { useMutation } from "@tanstack/react-query";
import { CircleAlertIcon, ExternalLinkIcon, RefreshCwIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { connectBoard, syncBoard } from "~/api/board";
import { queries, queryClient, unwrap } from "~/api/queries";

/** The state of the GitHub board above the tasks, with what can be done about it. */
export function BoardBar({ board }: { board: BoardStatus }) {
  const { t } = useTranslation("board");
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
          {t("create")}
        </Button>
        <span className="text-body-sm text-mute">{t("createHint")}</span>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {board.url ? (
          <Button asChild variant="outline">
            <a href={board.url} rel="noreferrer" target="_blank">
              {t("open")}
              <ExternalLinkIcon />
            </a>
          </Button>
        ) : null}
        <Button loading={run.isPending} onClick={() => run.mutate(syncBoard)} variant="ghost">
          <RefreshCwIcon />
          {t("sync")}
        </Button>
        <span className="text-body-sm text-mute">
          {board.lastSyncAt ? t("lastSync", { time: formatClockTime(board.lastSyncAt) }) : t("neverSynced")}
          {board.unassigned > 0 ? t("unassigned", { total: board.unassigned }) : ""}
        </span>
      </div>
      {board.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>{t("syncFailed")}</AlertTitle>
          <AlertDescription>{board.error}</AlertDescription>
        </Alert>
      ) : null}
    </>
  );
}
