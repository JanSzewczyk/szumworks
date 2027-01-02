import { defineConfig } from "i18next-cli";

/** The server has no texts of its own, so its use of these ones is checked here. */
export default defineConfig({
  extract: {
    defaultNS: "errors",
    input: ["src/**/*.ts", "../../apps/server/src/**/*.ts"],
    output: "src/i18n/locales/{{language}}/{{namespace}}.json",
    /** Keys built at run time, which the search for unused texts cannot see. */
    preservePatterns: [
      "autonomy:mainCi.*",
      "boardSync:fields.*",
      "checks:titles.*",
      "member:crew.*",
      "member:hunter.*",
      "member:proposed.*",
      "member:triage.*",
      "prompt:lines.*",
      "pullRequest:proof.*",
      "routine:proposalLeft_*",
      "routine:titles.*"
    ],
    primaryLanguage: "pl"
  },
  locales: ["pl", "en"],
  /** Used only with a `context`, so they have no text of their own. */
  status: { ignoreKeys: ["routine:proposal.size", "routine:proposalLeft"] },
  types: {
    input: ["src/i18n/locales/pl/*.json"],
    output: "src/@types/i18next.d.ts",
    resourcesFile: "src/@types/resources.d.ts"
  }
});
