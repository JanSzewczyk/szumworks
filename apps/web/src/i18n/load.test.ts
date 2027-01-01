import { getLanguage, Language } from "@szumworks/shared/i18n/language";
import i18next from "i18next";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { loadLanguage } from "./load";

const page = { documentElement: { lang: "" } };

beforeEach(() => {
  vi.stubGlobal("document", page);
  page.documentElement.lang = "";
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function browserAsksFor(...languages: Array<string>): void {
  vi.stubGlobal("navigator", { language: languages[0], languages });
}

function serverAnswers(language: Language | null) {
  const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(Response.json({ language })));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

test.each([
  ["a supported language", ["en-US"], Language.EN],
  ["a later supported language", ["de-DE", "en-GB"], Language.EN],
  ["Polish", ["pl-PL"], Language.PL],
  ["only languages the app does not have", ["de-DE", "fr"], Language.PL]
])("without a choice follows a browser that asks for %s", async (_name, languages, expected) => {
  browserAsksFor(...languages);
  serverAnswers(null);

  await loadLanguage();

  expect(getLanguage()).toBe(expected);
  expect(page.documentElement.lang).toBe(expected);
});

test("the user's choice wins over the browser", async () => {
  browserAsksFor("en-US");
  serverAnswers(Language.PL);

  await loadLanguage();

  expect(getLanguage()).toBe(Language.PL);
});

test("keeps the language it has when the server does not answer", async () => {
  await i18next.changeLanguage(Language.EN);
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("fetch failed")));

  await loadLanguage();

  expect(page.documentElement.lang).toBe(Language.EN);
});

test("tells the server which language the page is in", async () => {
  await i18next.changeLanguage(Language.EN);
  const fetch = serverAnswers(null);

  await loadLanguage();

  expect(new Headers(fetch.mock.calls[0]?.[1]?.headers).get("accept-language")).toBe(Language.EN);
});
