import { ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";

/** What a page that did not load tells the user: each kind has its own icon and title. */
export type ErrorView = "denied" | "failed" | "offline";

export function errorView(error: unknown): ErrorView {
  if (!(error instanceof ServiceError)) return "failed";
  if (error.isRetryable) return "offline";
  return error.code === ServiceErrorCode.PERMISSION_DENIED ? "denied" : "failed";
}
