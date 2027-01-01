import { getLogger } from "@logtape/logtape";
import { Language } from "@szumworks/shared/i18n/language";
import type { MiddlewareHandler } from "hono";
import { accepts } from "hono/accepts";

import type { LanguageStore } from "#system/language";

const log = getLogger(["app", "http", "language"]);

/** The page names the language it shows in `Accept-Language`; a request without one the app has changes nothing. */
export function browserLanguage(language: LanguageStore): MiddlewareHandler {
  return async (c, next) => {
    const wanted = accepts(c, { default: "", header: "Accept-Language", supports: Object.values(Language) });
    const match = Object.values(Language).find((item) => item === wanted);
    const [error] = match ? language.follow(match) : [null];
    if (error) log.warn("Save browser language failed", { error });
    await next();
  };
}
