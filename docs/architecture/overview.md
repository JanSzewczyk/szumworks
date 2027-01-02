# Architecture overview

```
browser ── HTTP + SSE ──▶ server (127.0.0.1:4310)
                            ├─ SQLite (~/.szumworks/szumworks.db)
                            ├─ git worktrees, project commands (sandbox or Docker)
                            ├─ Claude Agent SDK ──▶ member sessions
                            └─ gh ──▶ GitHub
```

| Part | Path | Stack |
| --- | --- | --- |
| Web | [apps/web](../../apps/web/) | React 19, Vite, TanStack Router and Query, React Hook Form, `@szum-tech/design-system`, i18next, Storybook |
| Server | [apps/server](../../apps/server/) | Node 26 native TypeScript, Hono, Drizzle and better-sqlite3, Claude Agent SDK, playwright-core, logtape |
| Shared | [packages/shared](../../packages/shared/) | Zod schemas, types, constants, pure functions, `ServiceError`, server texts |

npm workspaces. The server and `shared` have no build step.

## Boundaries

- The server owns the database, the repositories and GitHub; the web only calls `/api/`.
- Agent sessions get a worktree and a role's tools; never credentials ([security](../security/security.md)).
- The engine decides whether work starts; the Foreman and the buttons only ask.
- Both sides validate with the same Zod schemas.

## Startup

[index.ts](../../apps/server/src/index.ts) wires everything by hand (factory functions, no DI container):

1. Open the data folder and database, migrate, load the language, create the missing [built-in templates](../product/projects-and-team.md#ready-made-additions).
2. Listen on `127.0.0.1`.
3. Stop leftover processes, recover gate runs, start checks and board sync.
4. Check Docker, recover runs.
5. Start the Foreman, the outcome watcher and evaluations.

Recovery runs after listening, so a second instance that cannot get the port never touches the first one's runs. On `SIGINT`/`SIGTERM` all loops stop and runs stay resumable.
