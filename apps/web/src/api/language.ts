import { ApiPath, type LanguageSetting, LanguageSettingSchema, type Result } from "@szumworks/shared";

import { request } from "./request.ts";

function parse(body: unknown): LanguageSetting {
  return LanguageSettingSchema.parse(body);
}

export function getLanguageSetting(signal?: AbortSignal): Promise<Result<LanguageSetting>> {
  return request("Language", ApiPath.LANGUAGE, parse, { signal });
}

export function saveLanguageSetting(setting: LanguageSetting): Promise<Result<LanguageSetting>> {
  return request("Language", ApiPath.LANGUAGE, parse, { body: setting, method: "PUT" });
}
