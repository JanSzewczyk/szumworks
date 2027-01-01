import type { LogRecord } from "@logtape/logtape";
import { expect, test } from "vitest";

import { redacted } from "#lib/logging";

test("keeps the stack and cause of a logged error and drops secrets", () => {
  const written: Array<LogRecord> = [];
  const sink = redacted((record) => written.push(record));

  sink({
    category: ["app"],
    level: "error",
    message: ["failed"],
    properties: { error: new Error("boom", { cause: new Error("root") }), token: "secret-value" },
    rawMessage: "failed",
    timestamp: Date.now()
  });

  expect(written[0]?.properties.error).toMatchObject({
    cause: { message: "root" },
    message: "boom",
    stack: expect.stringContaining("boom")
  });
  expect(written[0]?.properties).not.toHaveProperty("token");
});
