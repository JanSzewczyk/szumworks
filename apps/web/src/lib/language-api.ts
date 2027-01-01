import { ApiPath } from "@szumworks/shared/constants/api";
import { type LanguageSetting, LanguageSettingSchema } from "@szumworks/shared/i18n/language";
import type { Result } from "@szumworks/shared/lib/service-error";

import { request } from "./request";

function parse(body: unknown): LanguageSetting {
  return LanguageSettingSchema.parse(body);
}

export function getLanguageSetting(signal?: AbortSignal): Promise<Result<LanguageSetting>> {
  return request("Language", ApiPath.LANGUAGE, parse, { signal });
}

export function saveLanguageSetting(setting: LanguageSetting): Promise<Result<LanguageSetting>> {
  return request("Language", ApiPath.LANGUAGE, parse, { body: setting, method: "PUT" });
}
