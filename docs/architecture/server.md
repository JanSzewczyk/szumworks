# Server

Modules in [apps/server/src](../../apps/server/src/). Each owns its repository and, where exposed, its `routes.ts`.

| Module | Responsibility |
| --- | --- |
| `adapters` | Ports to the outside: Claude agent, code host (GitHub), processes, command sandbox |
| `autonomy` | Level 2: conditions, the tool patch class, branch protection |
| `board` | Tasks and the GitHub board synchronization |
| `catalog` | Projects, repository scan (the model's session and the check of its evidence), projects folder and folder browsing, gate runner, agent and skill catalog, project activity and GitHub details |
| `container` | Docker containers and the gateway proxy |
| `db` | Schema, migrations, backups |
| `discovery` | Evidence, proposals and the user's answers |
| `engine` | Runs: flow, steps, access rules, worktrees, prompts, evidence, publishing, QA browser |
| `evals` | Cases, trials in a separate engine, scoring, budget |
| `flows` | Edited flows and their versions |
| `foreman` | Takes ready tasks and routines; factory settings |
| `http` | Hono app, host and origin guards, browser language |
| `lib` | Logging, text likeness |
| `scheduler` | Guard checks and their queue |
| `specs` | Feature documents and the plan check |
| `statistics` | Run facts, measures, member results, outcomes after merge |
| `system` | Data folder, settings, language, identity, Claude usage |
| `team` | Agents (`templates`), members, versions, proposals |
| `work` | One list of what the foreman and the guard do and have before them; it reads both, and neither depends on it. The order set by hand (`order.ts`), which both follow |

## Conventions

- Fallible functions return `[error, data]` with a `ServiceError`.
- Dependencies are passed into `create*` factories; `index.ts` is the only composition root.
- Own modules are imported through the `#` subpath.
- Logs: logtape, JSON context with a request id.

## Background loops

| Loop | Interval |
| --- | --- |
| Engine tick (waiting runs, open pull requests) | 60 s |
| Foreman | 60 s |
| Board sync | 60 s, 1 s after a change |
| Scheduler (Guard) | 30 s |
| Outcomes after merge | 1 h |
