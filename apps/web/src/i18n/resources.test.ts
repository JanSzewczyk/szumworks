import { sharedResources } from "@szumworks/shared/i18n/resources";
import { expect, test } from "vitest";

import { webResources } from "./resources";

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

/** Every key with the placeholders and tags of its text; plural forms count as one key, as languages differ in them. */
function shape(value: unknown, path = ""): Record<string, Array<string>> {
  if (typeof value === "string") {
    const marks = value.match(/\{\{[^}]+\}\}|<\/?\w+\/?>/g) ?? [];
    return { [path.replace(PLURAL_SUFFIX, "")]: [...new Set(marks)].sort((a, b) => a.localeCompare(b)) };
  }
  return Object.assign({}, ...Object.entries(value ?? {}).map(([key, item]) => shape(item, `${path}/${key}`)));
}

test("Polish and English have the same keys with the same placeholders", () => {
  expect(shape(webResources.en)).toEqual(shape(webResources.pl));
  expect(shape(sharedResources.en)).toEqual(shape(sharedResources.pl));
});

test("the page's namespaces do not replace the shared ones", () => {
  const shared = Object.keys(sharedResources.pl);

  expect(Object.keys(webResources.pl).filter((namespace) => shared.includes(namespace))).toEqual([]);
});
