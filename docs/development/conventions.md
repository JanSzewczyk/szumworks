# Conventions

The rules live in [CLAUDE.md](../../CLAUDE.md) (stack, code, i18n, web structure) and [AGENTS.md](../../AGENTS.md) (design system). This page says how to do common changes.

## Change the schema

1. Edit [schema.ts](../../apps/server/src/db/schema.ts).
2. `npm run db:generate`, commit the migration.
3. Update [data model](../architecture/data-model.md).

Migrations apply at startup, after a backup of an existing database.

## Add an API route

1. Path in [api.ts](../../packages/shared/src/constants/api.ts), under `/api/`.
2. Zod schema in `packages/shared/src/schemas/`.
3. Handler in the module's `routes.ts`.
4. Request function in the slice's `api/`, hook in `queries/` or `mutations/`.
5. Update [API](../architecture/api.md).

## Add a text

1. Add it to `pl` and `en` of one namespace: pages in `apps/web/src/i18n/locales/`, server and shared in `packages/shared/src/i18n/locales/`.
2. `npm run i18n:types`, commit the types.

## Add a page

1. `features/{domain}/pages/`, exported through `index.ts`.
2. Route in `router.tsx`, menu entry in the layout.
3. Stories for its components.

## Change a flow or limit

Flow definitions and defaults are in `packages/shared/src/constants/`. Update [engine](../architecture/engine.md) and the product page that names the value.
