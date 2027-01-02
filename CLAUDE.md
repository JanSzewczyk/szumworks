@AGENTS.md

# Szumworks

Local app: `apps/web` (React 19, Vite, TanStack Router and Query, React Hook Form, `@szum-tech/design-system`), `apps/server` (Node 26, Hono, SQLite through Drizzle and better-sqlite3), `packages/shared` (Zod schemas, `ServiceError`). npm workspaces, no Nx.

- Gate: `npm run check` (type-check, Biome, knip, ds:check, i18n:check, tests, build). The story tests need Chromium: `npx playwright install chromium`.
- Stories: `<component>.stories.tsx` next to the component, CSF factories, `import preview from "#.storybook/preview"`. They are shown and tested in English.
- The server and the `shared` package run on Node's native TypeScript: no enums, no build step.
- `shared` has no root entry point: import a module by name (`@szumworks/shared/schemas/task`), inside `shared` too. Every file in `packages/shared/src` is exported, except tests.
- `shared/src` is split by kind, and a file is named after its domain only: `types/` (const objects with their type, hand-written types), `schemas/` (Zod and `z.infer`), `constants/` (static data), `utils/` (pure functions and their tests), `lib/` (`ServiceError`).
- No `.ts`/`.tsx` extensions in imports. The server imports its own modules through the `#` subpath (`#db/client` is `src/db/client.ts`). Neither it nor `shared` may use a relative path: Node cannot resolve one without an extension. JSON imports stay relative. In `web` use relative paths or `~/`.
- Functions that can fail return `[error, data]` (`Result<T>`).
- The server listens only on `127.0.0.1`. Every new API route must be under `/api/`, because `originGuard` works there.
- In tests and trial runs set `SZUMWORKS_HOME`; do not touch `~/.szumworks`.
- Schema change: `npm run db:generate` and commit the migration.
- Code and documentation in English.
- One version for the whole app, in the root `package.json`. semantic-release sets it after a merge to `main`; never change it or `CHANGELOG.md` by hand (`docs/operations/releases.md`).
- `docs/` is the source of truth: a change of behaviour, schema, API or limit updates it in the same pull request (map and rules in `docs/README.md`).
- No user-facing text in components or services. Texts live in i18next JSON, one file per language and namespace: page texts in `apps/web/src/i18n/locales/{pl,en}/`, server and shared texts in `packages/shared/src/i18n/locales/{pl,en}/`. A namespace name is used in only one of the two.
  - Components: `const { t } = useTranslation("tasks")`. Elsewhere: `i18next.t("errors:noBranch", { branch })`, called where the text is used, never in a module-level constant; in Zod use `{ error: () => i18next.t("validation:title") }`.
  - Write whole sentences; use `context` for variants instead of joining fragments. `count` is reserved for plural forms.
  - After editing the JSON run `npm run i18n:types` and commit `src/@types/resources.d.ts`.

## Structure of `apps/web/src`

- `app/`: `router.tsx` (paths, pages, loaders, `validateSearch` and nothing else), `layout/`, styles, fonts.
- `features/{domain}/`: one slice per domain. A folder exists only when it has content.
  - `pages/`: page components; they take route params as props and read their own data.
  - `components/`: parts of pages, with their stories.
  - `api/`: request functions and `queryOptions` (`query-options.ts` holds the keys).
  - `queries/`: read hooks. `mutations/`: write hooks, including cache invalidation.
  - `schemas/`, `utils/`, `constants/`, `test/`.
  - `index.ts`: the public API.
- `components/ui/`, `lib/`, `utils/`, `test/`: the shared layer.
- Imports go one way: shared layer → `features` → `app`. From outside a slice import only `~/features/{domain}`; inside it use relative paths. Slices may use each other through `index.ts`, but not at module top level (the cycle would break). Components and pages do not import `api/`. Biome checks these.
- Toasts, navigation and local state changes go into the callbacks of a mutation hook, not into `mutate()` options, which do not fire after the component unmounts.
