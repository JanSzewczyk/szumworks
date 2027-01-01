import { expect, test } from "vitest";

import { parseSettingsGroup, SettingsGroup } from "./settings-group.ts";

test.each([
  ["team", SettingsGroup.TEAM],
  ["data", SettingsGroup.DATA],
  ["nope", SettingsGroup.GENERAL],
  [undefined, SettingsGroup.GENERAL]
])("the address %j opens the group %s", (value, group) => {
  expect(parseSettingsGroup(value)).toBe(group);
});
