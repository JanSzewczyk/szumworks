import { Alert, AlertDescription, AlertTitle, Button } from "@szum-tech/design-system";
import { formatClockTime } from "@szumworks/shared/i18n/language";
import type { BoardStatus } from "@szumworks/shared/schemas/board";
import { CircleAlertIcon, ExternalLinkIcon, RefreshCwIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useBoardAction } from "../mutations/use-board-action";

/** The state of the GitHub board above the tasks, with what can be done about it. */
export function BoardBar({ board }: { board: BoardStatus }) {
  const { t } = useTranslation("board");
  const run = useBoardAction();

  if (!board.connected) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Button loading={run.isPending} onClick={() => run.mutate("connect")} variant="outline">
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
        <Button loading={run.isPending} onClick={() => run.mutate("sync")} variant="ghost">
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
