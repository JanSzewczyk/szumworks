import { ApiPath } from "@szumworks/shared/constants/api";
import { LanguageSettingSchema } from "@szumworks/shared/i18n/language";
import { Hono } from "hono";

import { fail, readBody, reply } from "#catalog/routes";
import type { LanguageStore } from "#system/language";

export function languageRoutes({ language }: { language: LanguageStore }): Hono {
  const app = new Hono();

  app.get(ApiPath.LANGUAGE, (c) => reply(c, language.load()));

  app.put(ApiPath.LANGUAGE, async (c) => {
    const [bodyError, body] = await readBody(c, LanguageSettingSchema);
    return bodyError ? fail(c, bodyError) : reply(c, language.save(body));
  });

  return app;
}
