import { Alert, AlertDescription, AlertTitle, Button, toast } from "@szum-tech/design-system";
import { type BoardStatus, formatClockTime, type Result } from "@szumworks/shared";
import { useRouter } from "@tanstack/react-router";
import { CircleAlertIcon, ExternalLinkIcon, RefreshCwIcon } from "lucide-react";
import * as React from "react";

import { connectBoard, syncBoard } from "~/api/board.ts";
import { ui } from "~/i18n/index.ts";

/** The state of the GitHub board above the tasks, with what can be done about it. */
export function BoardBar({ board }: { board: BoardStatus }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const text = ui().board;

  async function run(action: () => Promise<Result<BoardStatus>>): Promise<void> {
    setBusy(true);
    const [error] = await action();
    setBusy(false);
    if (error) toast.error(error.message);
    await router.invalidate();
  }

  if (!board.connected) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Button loading={busy} onClick={() => void run(connectBoard)} variant="outline">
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
        <Button loading={busy} onClick={() => void run(syncBoard)} variant="ghost">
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
