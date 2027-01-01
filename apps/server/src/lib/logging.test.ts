import type { LogRecord } from "@logtape/logtape";
import { expect, test } from "vitest";

import { redacted } from "./logging.ts";

test("keeps the stack and cause of a logged error and drops secrets", () => {
  const written: Array<LogRecord> = [];
  const sink = redacted((record) => written.push(record));

  sink({
    category: ["app"],
    level: "error",
    message: ["failed"],
    rawMessage: "failed",
    timestamp: Date.now(),
    properties: { error: new Error("boom", { cause: new Error("root") }), token: "secret-value" }
  });

  expect(written[0]?.properties.error).toMatchObject({
    message: "boom",
    stack: expect.stringContaining("boom"),
    cause: { message: "root" }
  });
  expect(written[0]?.properties).not.toHaveProperty("token");
});
