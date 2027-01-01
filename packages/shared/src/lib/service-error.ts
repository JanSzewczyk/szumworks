export const ServiceErrorCode = {
  ALREADY_EXISTS: "already-exists",
  INTERNAL: "internal",
  NOT_FOUND: "not-found",
  PERMISSION_DENIED: "permission-denied",
  TIMEOUT: "timeout",
  UNAVAILABLE: "unavailable",
  VALIDATION: "validation"
} as const;

export type ServiceErrorCode = (typeof ServiceErrorCode)[keyof typeof ServiceErrorCode];

export class ServiceError extends Error {
  readonly code: ServiceErrorCode;
  readonly isRetryable: boolean;

  constructor(code: ServiceErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "ServiceError";
    this.code = code;
    this.isRetryable = code === ServiceErrorCode.TIMEOUT || code === ServiceErrorCode.UNAVAILABLE;
  }

  get isNotFound(): boolean {
    return this.code === ServiceErrorCode.NOT_FOUND;
  }

  get isAlreadyExists(): boolean {
    return this.code === ServiceErrorCode.ALREADY_EXISTS;
  }

  get isPermissionDenied(): boolean {
    return this.code === ServiceErrorCode.PERMISSION_DENIED;
  }
}

export type Result<T> = [ServiceError, null] | [null, T];

export function categorizeServiceError(error: unknown, resource: string): ServiceError {
  if (error instanceof ServiceError) return error;
  if (error instanceof Error && error.name === "TimeoutError") {
    return new ServiceError(ServiceErrorCode.TIMEOUT, `${resource} timed out`, { cause: error });
  }
  return new ServiceError(ServiceErrorCode.INTERNAL, `${resource} failed`, { cause: error });
}
