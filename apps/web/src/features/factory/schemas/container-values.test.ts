import { DEFAULT_CONTAINER_SETTINGS } from "@szumworks/shared/constants/container";
import { expect, test } from "vitest";

import { ContainerFormSchema, toContainerFields } from "./container-values";

const FIELDS = toContainerFields(DEFAULT_CONTAINER_SETTINGS);

test("reads one address from a line", () => {
  const { data } = ContainerFormSchema.safeParse({ ...FIELDS, hosts: " registry.npmjs.org \n\nGitHub.com\n" });
  expect(data?.hosts).toEqual(["registry.npmjs.org", "github.com"]);
});

test("says what is wrong with an address at the field itself", () => {
  const { error } = ContainerFormSchema.safeParse({ ...FIELDS, hosts: "127.0.0.1\nhttps://github.com" });
  expect(error?.issues).toHaveLength(1);
  expect(error?.issues[0]).toMatchObject({ path: ["hosts"] });
});
