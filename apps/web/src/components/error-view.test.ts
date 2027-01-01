import { ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { expect, test } from "vitest";

import { errorView } from "./error-view";

test.each([
  [ServiceErrorCode.UNAVAILABLE, "offline"],
  [ServiceErrorCode.TIMEOUT, "offline"],
  [ServiceErrorCode.PERMISSION_DENIED, "denied"],
  [ServiceErrorCode.INTERNAL, "failed"],
  [ServiceErrorCode.VALIDATION, "failed"]
])("a page refused with %s looks %s", (code, view) => {
  expect(errorView(new ServiceError(code, "message"))).toBe(view);
});

test.each([new Error("broken"), "broken", undefined])("anything else that was thrown looks failed: %s", (error) => {
  expect(errorView(error)).toBe("failed");
});
