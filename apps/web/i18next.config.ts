import { defineConfig } from "i18next-cli";

/** Texts of the page. Those of `@szumworks/shared` are checked in its own configuration. */
export default defineConfig({
  extract: {
    defaultNS: "errors",
    ignoreNamespaces: ["validation"],
    input: ["src/**/*.{ts,tsx}"],
    output: "src/i18n/locales/{{language}}/{{namespace}}.json",
    /** Keys built at run time, which the search for unused texts cannot see. */
    preservePatterns: [
      "app:errorTitles.*",
      "catalog:kinds.*",
      "common:configChanges.*",
      "evaluations:caseStates.*",
      "evaluations:form.kinds.*",
      "evaluations:outcomes.*",
      "evaluations:setHints.*",
      "evaluations:sets.*",
      "evaluations:stateHints.*",
      "evaluations:status.*",
      "evaluations:stopReasons.*",
      "flows:about.*",
      "flows:gates.*",
      "flows:names.*",
      "flows:when.*",
      "nav:*",
      "projects:gate.run.*",
      "projects:gate.step.*",
      "projects:lines.levels.*",
      "projects:status.*",
      "runs:changes.kinds.*",
      "runs:failures.*",
      "runs:finished.*",
      "runs:holds.*",
      "runs:notes.severity.*",
      "runs:proofs.kinds.*",
      "runs:publish.ci.*",
      "runs:publish.hints.*",
      "runs:report.severity.*",
      "runs:status.*",
      "runs:stepStatus.*",
      "runs:steps.*",
      "runs:talks.decisions.*",
      "schedule:checks.*",
      "schedule:days.*",
      "schedule:intervals.*",
      "schedule:outcomes.*",
      "schedule:routines.*",
      "settings:groups.*",
      "settings:sources.kinds.*",
      "settings:theme.options.*",
      "tasks:kinds.*",
      "tasks:lines.*",
      "tasks:priorities.*",
      "tasks:states.*",
      "team:baseKinds.*",
      "team:coverage.missing_*",
      "team:origins.*",
      "team:permissions.*",
      "team:roles.*",
      "team:worksWhen_*"
    ],
    primaryLanguage: "pl"
  },
  locales: ["pl", "en"],
  /** Used only with a `context`, so they have no text of their own. */
  status: { ignoreKeys: ["team:coverage.missing", "team:worksWhen"] },
  types: {
    input: ["src/i18n/locales/pl/*.json"],
    output: "src/@types/i18next.d.ts",
    resourcesFile: "src/@types/resources.d.ts"
  }
});
