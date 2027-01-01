@AGENTS.md

# Szumworks

Local app: `apps/web` (React 19, Vite, TanStack Router and Query, React Hook Form, `@szum-tech/design-system`), `apps/server` (Node 26, Hono, SQLite through Drizzle and better-sqlite3), `packages/shared` (Zod schemas, `ServiceError`). npm workspaces, no Nx.

- Gate: `npm run check` (type-check, Biome, knip, ds:check, i18n:check, tests, build). The story tests need Chromium: `npx playwright install chromium`.
- Stories: `<component>.stories.tsx` next to the component, CSF factories, `import preview from "#.storybook/preview"`. They are shown and tested in English.
- The server and the `shared` package run on Node's native TypeScript: no enums, no build step.
- `shared` has no root entry point: import a module by name (`@szumworks/shared/task`), inside `shared` too. Every file in `packages/shared/src` is exported, except tests.
- No `.ts`/`.tsx` extensions in imports. The server imports its own modules through the `#` subpath (`#db/client` is `src/db/client.ts`). Neither it nor `shared` may use a relative path: Node cannot resolve one without an extension. JSON imports stay relative. In `web` use relative paths or `~/`.
- Functions that can fail return `[error, data]` (`Result<T>`).
- The server listens only on `127.0.0.1`. Every new API route must be under `/api/`, because `originGuard` works there.
- In tests and trial runs set `SZUMWORKS_HOME`; do not touch `~/.szumworks`.
- Schema change: `npm run db:generate` and commit the migration.
- Code and documentation in English.
- No user-facing text in components or services. Texts live in i18next JSON, one file per language and namespace: page texts in `apps/web/src/i18n/locales/{pl,en}/`, server and shared texts in `packages/shared/src/i18n/locales/{pl,en}/`. A namespace name is used in only one of the two.
  - Components: `const { t } = useTranslation("tasks")`. Elsewhere: `i18next.t("errors:noBranch", { branch })`, called where the text is used, never in a module-level constant; in Zod use `{ error: () => i18next.t("validation:title") }`.
  - Write whole sentences; use `context` for variants instead of joining fragments. `count` is reserved for plural forms.
  - After editing the JSON run `npm run i18n:types` and commit `src/@types/resources.d.ts`.
