import { categorizeServiceError, type Result, ServiceError, ServiceErrorCode } from "@szumworks/shared";

const TIMEOUT_MS = 5000;

/** The one way to call the local server. */
export async function request<T>(
  resource: string,
  path: string,
  parse: (body: unknown) => T,
  signal?: AbortSignal
): Promise<Result<T>> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(path, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    if (!response.ok) {
      const code = response.status === 403 ? ServiceErrorCode.PERMISSION_DENIED : ServiceErrorCode.INTERNAL;
      return [new ServiceError(code, `${resource} failed with status ${response.status}`), null];
    }
    return [null, parse(await response.json())];
  } catch (error) {
    return [categorizeServiceError(error, resource), null];
  }
}
