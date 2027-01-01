import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { DEFAULT_LANGUAGE, getLanguage, Language } from "@szumworks/shared";
import i18next from "i18next";
import { afterEach, beforeEach, expect, test } from "vitest";

import { createCatalogRepository } from "../catalog/repository.ts";
import { createLanguageStore } from "./language.ts";
import { languageRoutes } from "./language-routes.ts";
import { openStorage, type Storage } from "./storage.ts";

let tmp: string;
let storage: Storage;

beforeEach(async () => {
  tmp = mkdtempSync(path.join(tmpdir(), "szumworks-language-"));
  const [error, opened] = await openStorage(tmp);
  if (error) throw error;
  storage = opened;
});

afterEach(async () => {
  await i18next.changeLanguage(DEFAULT_LANGUAGE);
  storage.close();
  rmSync(tmp, { force: true, recursive: true });
});

function put(body: unknown) {
  return languageRoutes({ language: createLanguageStore(storage.database) }).request("/api/language", {
    body: JSON.stringify(body),
    method: "PUT"
  });
}

test("a new database speaks Polish", () => {
  const [, setting] = createLanguageStore(storage.database).load();

  expect(setting).toEqual({ language: Language.PL });
});

test("the chosen language survives a restart", async () => {
  await put({ language: "en" });
  await i18next.changeLanguage(DEFAULT_LANGUAGE);

  createLanguageStore(storage.database).load();

  expect(getLanguage()).toBe(Language.EN);
});

test("what the server writes follows the chosen language", async () => {
  await put({ language: "en" });
  const repository = createCatalogRepository(storage.database);

  const [error] = repository.find("missing");
  const [, profiles] = repository.profiles();

  expect(error?.message).toBe("There is no such project");
  expect(profiles?.find((profile) => profile.id === "other")?.name).toBe("Other");
});

test("an unknown language is refused and changes nothing", async () => {
  const response = await put({ language: "de" });

  expect(response.status).toBe(422);
  expect(getLanguage()).toBe(Language.PL);
});
