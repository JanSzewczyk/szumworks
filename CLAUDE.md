# Szumworks

Local app: `apps/web` (React 19, Vite, TanStack Router, `@szum-tech/design-system`), `apps/server` (Node 26, Hono, SQLite through Drizzle and better-sqlite3), `packages/shared` (Zod schemas, `ServiceError`). npm workspaces, no Nx.

- Gate: `npm run check` (type-check, Biome, knip, ds:check, tests, build).
- The server and the `shared` package run on Node's native TypeScript: imports with the `.ts` extension, no enums, no build step.
- Functions that can fail return `[error, data]` (`Result<T>`).
- The server listens only on `127.0.0.1`. Every new API route must be under `/api/`, because `originGuard` works there.
- In tests and trial runs set `SZUMWORKS_HOME`; do not touch `~/.szumworks`.
- Schema change: `npm run db:generate` and commit the migration.
- Interface in Polish; code and documentation in English.
