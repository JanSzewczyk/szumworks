import { ApiPath } from "@szumworks/shared/constants/api";
import type { Result } from "@szumworks/shared/lib/service-error";
import { type BoardStatus, BoardStatusSchema, type TaskCard, TaskCardSchema } from "@szumworks/shared/schemas/board";

import { request } from "~/lib/request";

/** Creating the board and sending many cards take a while. */
const GITHUB_TIMEOUT_MS = 180_000;

function board(path: string, method: "GET" | "POST" | "DELETE", signal?: AbortSignal): Promise<Result<BoardStatus>> {
  return request("Board", path, (body) => BoardStatusSchema.parse(body), {
    method,
    signal,
    timeoutMs: GITHUB_TIMEOUT_MS
  });
}

export function getBoard(signal?: AbortSignal): Promise<Result<BoardStatus>> {
  return board(ApiPath.BOARD, "GET", signal);
}

export function connectBoard(): Promise<Result<BoardStatus>> {
  return board(ApiPath.BOARD, "POST");
}

export function syncBoard(): Promise<Result<BoardStatus>> {
  return board(`${ApiPath.BOARD}/sync`, "POST");
}

function taskPath(id: string): string {
  return `${ApiPath.TASKS}/${encodeURIComponent(id)}`;
}

export function getTaskCard(taskId: string, signal?: AbortSignal): Promise<Result<TaskCard>> {
  return request("Card", `${taskPath(taskId)}/card`, (body) => TaskCardSchema.parse(body), { signal });
}

/** `shown` is the text the person agreed to publish; a different one is refused. */
export function publishTask(taskId: string, shown: { title: string; body: string }): Promise<Result<TaskCard>> {
  return request("Issue", `${taskPath(taskId)}/issue`, (body) => TaskCardSchema.parse(body), {
    body: shown,
    method: "POST",
    timeoutMs: GITHUB_TIMEOUT_MS
  });
}
