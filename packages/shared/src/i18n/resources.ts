import enBoardSync from "./locales/en/boardSync.json" with { type: "json" };
import enChecks from "./locales/en/checks.json" with { type: "json" };
import enErrors from "./locales/en/errors.json" with { type: "json" };
import enMember from "./locales/en/member.json" with { type: "json" };
import enProfiles from "./locales/en/profiles.json" with { type: "json" };
import enPrompt from "./locales/en/prompt.json" with { type: "json" };
import enPullRequest from "./locales/en/pullRequest.json" with { type: "json" };
import enValidation from "./locales/en/validation.json" with { type: "json" };
import plBoardSync from "./locales/pl/boardSync.json" with { type: "json" };
import plChecks from "./locales/pl/checks.json" with { type: "json" };
import plErrors from "./locales/pl/errors.json" with { type: "json" };
import plMember from "./locales/pl/member.json" with { type: "json" };
import plProfiles from "./locales/pl/profiles.json" with { type: "json" };
import plPrompt from "./locales/pl/prompt.json" with { type: "json" };
import plPullRequest from "./locales/pl/pullRequest.json" with { type: "json" };
import plValidation from "./locales/pl/validation.json" with { type: "json" };

/** Texts of the server and of this package. Each app adds them to its own i18next setup. */
export const sharedResources = {
  en: {
    boardSync: enBoardSync,
    checks: enChecks,
    errors: enErrors,
    member: enMember,
    profiles: enProfiles,
    prompt: enPrompt,
    pullRequest: enPullRequest,
    validation: enValidation
  },
  pl: {
    boardSync: plBoardSync,
    checks: plChecks,
    errors: plErrors,
    member: plMember,
    profiles: plProfiles,
    prompt: plPrompt,
    pullRequest: plPullRequest,
    validation: plValidation
  }
};
