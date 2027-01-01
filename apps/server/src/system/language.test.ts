import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { DEFAULT_LANGUAGE, getLanguage, Language } from "@szumworks/shared/i18n/language";
import { Hono } from "hono";
import i18next from "i18next";
import { afterEach, beforeEach, expect, test } from "vitest";

import { createCatalogRepository } from "#catalog/repository";
import { browserLanguage } from "#http/browser-language";
import { createLanguageStore, type LanguageStore } from "#system/language";
import { languageRoutes } from "#system/language-routes";
import { openStorage, type Storage } from "#system/storage";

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

/** One request of the page through the middleware, as the server mounts it. */
async function visit(language: LanguageStore, acceptLanguage?: string) {
  const app = new Hono().use("/api/*", browserLanguage(language)).route("/", languageRoutes({ language }));
  const response = await app.request("/api/language", {
    headers: acceptLanguage === undefined ? {} : { "accept-language": acceptLanguage }
  });
  return response.json();
}

test("a new database holds no choice and speaks Polish", () => {
  const [, setting] = createLanguageStore(storage.database).load();

  expect(setting).toEqual({ language: null });
  expect(getLanguage()).toBe(Language.PL);
});

test("without a choice the server follows the browser, also after a restart", async () => {
  const language = createLanguageStore(storage.database);
  language.load();

  const answer = await visit(language, "en");
  const afterVisit = getLanguage();
  await i18next.changeLanguage(DEFAULT_LANGUAGE);
  createLanguageStore(storage.database).load();

  expect(answer).toEqual({ language: null });
  expect(afterVisit).toBe(Language.EN);
  expect(getLanguage()).toBe(Language.EN);
});

test.each([undefined, "*", "de-DE,de;q=0.9"])("a request that accepts %s keeps the language", async (header) => {
  const language = createLanguageStore(storage.database);
  language.load();
  await visit(language, "en");

  await visit(language, header);

  expect(getLanguage()).toBe(Language.EN);
});

test("the choice wins over the browser until it is taken back", async () => {
  const language = createLanguageStore(storage.database);
  language.load();
  await visit(language, "en");

  language.save({ language: Language.PL });
  await visit(language, "en");
  const chosen = getLanguage();
  language.save({ language: null });

  expect(chosen).toBe(Language.PL);
  expect(getLanguage()).toBe(Language.EN);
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
