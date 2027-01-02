import { ServiceError, ServiceErrorCode } from "@szumworks/shared/lib/service-error";
import { expect, test } from "vitest";

import { saveEach } from "./save-each";

test("sends in order, and goes on after a refusal", async () => {
  const sent: Array<string> = [];
  const results = await saveEach(["a", "b", "c"], async (save) => {
    sent.push(save);
    return save === "b" ? [new ServiceError(ServiceErrorCode.UNAVAILABLE, "No"), null] : [null, save];
  });

  expect(sent).toEqual(["a", "b", "c"]);
  expect(results).toEqual([
    { error: null, save: "a" },
    { error: "No", save: "b" },
    { error: null, save: "c" }
  ]);
});
