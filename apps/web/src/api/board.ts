import {
  ApiPath,
  type BoardStatus,
  BoardStatusSchema,
  type Result,
  type TaskCard,
  TaskCardSchema
} from "@szumworks/shared";

import { request } from "./request.ts";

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

export function publishTask(taskId: string): Promise<Result<TaskCard>> {
  return request("Issue", `${taskPath(taskId)}/issue`, (body) => TaskCardSchema.parse(body), {
    method: "POST",
    timeoutMs: GITHUB_TIMEOUT_MS
  });
}
