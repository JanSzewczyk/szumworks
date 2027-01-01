import { getLanguage } from "@szumworks/shared/i18n/language";
import {
  categorizeServiceError,
  type Result,
  ServiceError,
  ServiceErrorCode
} from "@szumworks/shared/lib/service-error";
import i18next from "i18next";

const TIMEOUT_MS = 30_000;

const CODE_BY_STATUS: Partial<Record<number, ServiceErrorCode>> = {
  403: ServiceErrorCode.PERMISSION_DENIED,
  404: ServiceErrorCode.NOT_FOUND,
  409: ServiceErrorCode.ALREADY_EXISTS,
  422: ServiceErrorCode.VALIDATION
};

export type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal | undefined;
  timeoutMs?: number;
};

async function refusal(resource: string, response: Response): Promise<ServiceError> {
  const body = (await response.json().catch(() => null)) as { message?: string } | null;
  const code = CODE_BY_STATUS[response.status] ?? ServiceErrorCode.INTERNAL;
  return new ServiceError(code, body?.message ?? i18next.t("app:serverError", { status: response.status }));
}

/** The one way to call the local server. */
export async function request<T>(
  resource: string,
  path: string,
  parse: (body: unknown) => T,
  options: RequestOptions = {}
): Promise<Result<T>> {
  const { method = "GET", body, signal, timeoutMs = TIMEOUT_MS } = options;
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(path, {
      /** The server cannot see the browser's settings, so it writes its texts in the language named here. */
      headers: {
        "accept-language": getLanguage(),
        ...(body === undefined ? {} : { "content-type": "application/json" })
      },
      method,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    if (!response.ok) return [await refusal(resource, response), null];
    return [null, parse(await response.json())];
  } catch (error) {
    /** `fetch` throws a `TypeError` when nothing answers. */
    if (!signal?.aborted && (error instanceof TypeError || timeout.aborted)) {
      const message = i18next.t("app:offline");
      return [new ServiceError(ServiceErrorCode.UNAVAILABLE, message, { cause: error }), null];
    }
    return [categorizeServiceError(error, resource), null];
  }
}
