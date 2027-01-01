# Szumworks

Lokalna aplikacja: `apps/web` (React 19, Vite, TanStack Router, `@szum-tech/design-system`), `apps/server` (Node 26, Hono, SQLite przez Drizzle i better-sqlite3), `packages/shared` (schematy Zod, `ServiceError`). npm workspaces, bez Nx.

- Bramka: `npm run check` (type-check, Biome, knip, ds:check, testy, build).
- Serwer i pakiet `shared` działają na natywnym TypeScripcie Node: importy z rozszerzeniem `.ts`, bez enumów, bez kroku budowania.
- Funkcje, które mogą zawieść, zwracają `[error, data]` (`Result<T>`).
- Serwer słucha tylko na `127.0.0.1`. Każda nowa trasa API musi być pod `/api/`, bo tam działa `originGuard`.
- W testach i próbach ustawiaj `SZUMWORKS_HOME`, nie dotykaj `~/.szumworks`.
- Zmiana schematu: `npm run db:generate` i commit migracji.
- Interfejs po polsku, kod po angielsku.
