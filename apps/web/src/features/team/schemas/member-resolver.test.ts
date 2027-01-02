import { DEFAULT_LIMITS } from "@szumworks/shared/constants/team";
import type { MemberInput } from "@szumworks/shared/schemas/team";
import { expect, test } from "vitest";

import { memberResolver } from "./member-resolver";

const resolve = memberResolver(DEFAULT_LIMITS, [
  { builtin: null, id: "t1", settings: { description: "writes code", name: "dev", role: "developer" }, usedIn: [] }
]);

const MEMBER: MemberInput = {
  enabled: true,
  isDefault: false,
  overrides: {},
  scope: { kind: "project" },
  templateId: "t1"
};

function check(input: MemberInput) {
  return resolve(input, undefined, { fields: {}, shouldUseNativeValidation: false });
}

test("a member that takes everything from its template is accepted", async () => {
  expect(await check(MEMBER)).toEqual({ errors: {}, values: MEMBER });
});

test("reports what the resolved member and its scope are missing", async () => {
  const result = await check({ ...MEMBER, scope: { kind: "modules", paths: [] }, templateId: null });

  expect(Object.keys(result.errors)).toEqual(["overrides", "scope"]);
  expect(result.values).toEqual({});
});
