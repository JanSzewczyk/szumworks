import { Alert, AlertDescription, AlertTitle, Button, toast } from "@szum-tech/design-system";
import type { BoardStatus, Result } from "@szumworks/shared";
import { useRouter } from "@tanstack/react-router";
import { CircleAlertIcon, ExternalLinkIcon, RefreshCwIcon } from "lucide-react";
import * as React from "react";

import { connectBoard, syncBoard } from "~/api/board.ts";

/** The state of the GitHub board above the tasks, with what can be done about it. */
export function BoardBar({ board }: { board: BoardStatus }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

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
          Utwórz tablicę na GitHubie
        </Button>
        <span className="text-body-sm text-mute">
          Prywatna tablica na Twoim koncie. Zadania lokalne i dotyczące bezpieczeństwa na nią nie trafiają.
        </span>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {board.url ? (
          <Button asChild variant="outline">
            <a href={board.url} rel="noreferrer" target="_blank">
              Tablica na GitHubie
              <ExternalLinkIcon />
            </a>
          </Button>
        ) : null}
        <Button loading={busy} onClick={() => void run(syncBoard)} variant="ghost">
          <RefreshCwIcon />
          Synchronizuj
        </Button>
        <span className="text-body-sm text-mute">
          {board.lastSyncAt
            ? `Ostatnio: ${new Date(board.lastSyncAt).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}`
            : "Jeszcze nie zsynchronizowana"}
          {board.unassigned > 0 ? ` · Karty bez projektu na tablicy: ${board.unassigned}` : ""}
        </span>
      </div>
      {board.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertTitle>Synchronizacja się nie udała</AlertTitle>
          <AlertDescription>{board.error}</AlertDescription>
        </Alert>
      ) : null}
    </>
  );
}
