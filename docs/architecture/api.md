# HTTP API

Base: `http://127.0.0.1:4310`. No authentication; host and origin are checked ([security](../security/security.md#http)). Paths: [constants/api.ts](../../packages/shared/src/constants/api.ts). Bodies are validated with the schemas in [shared/schemas](../../packages/shared/src/schemas/). Unknown `/api/` paths return 404.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/system/status` | Data folder and database status |
| GET | `/api/identity` | GitHub name and avatar |
| GET | `/api/claude-usage` | Claude plan limits |
| GET, PUT | `/api/language` | Language choice |
| GET, POST | `/api/projects` | List, add |
| GET | `/api/projects-overview` | Per project: 13 weeks of commits on the main branch, tasks created and check days, the newest 5 events, the start of a running gate |
| GET | `/api/projects/:id/github` | Description, homepage and latest release through `gh`, kept 10 min (1 min after a failure); all `null` for a remote outside GitHub, 503 when `gh` fails |
| GET, PUT, DELETE | `/api/projects/:id` | One project with `pathLabel`, its folder from `~`; removal is refused while a run is open and answers after a running gate |
| POST | `/api/projects/scan` | Propose from `{ path, branch?, projectId? }`; `projectId` is the project scanned again. Takes up to 6 minutes and stops when the client disconnects. 200 also without the model's answer, with the reason in `problem` |
| POST | `/api/projects/clone` | Clone, then scan; the same answer |
| GET | `/api/folders?path=` | Subfolders of a folder inside the home folder (`~` without `path`), without hidden ones; 403 outside it |
| GET, PUT | `/api/projects-folder` | The projects folder, its repositories that are not projects and the number of those that are; PUT `{ path }`, inside the home folder |
| GET, POST | `/api/projects/:id/gate-runs` | Newest 20 runs without steps; run the gate |
| PUT | `/api/projects/:id/service` | Switches of the project and its lines |
| GET | `/api/agent-catalog` | Agents and skills |
| GET | `/api/name-check` | Names nothing defines |
| GET, PUT | `/api/member-defaults` | Default limits |
| GET, POST | `/api/team-templates` | Agents, called templates in the code |
| PUT, DELETE | `/api/team-templates/:id` | One agent; DELETE gives 403 for a built-in one, 409 for one in use |
| GET, POST | `/api/projects/:id/team` | Team, add a member |
| POST | `/api/projects/:id/team/proposal` | Fill an empty team |
| POST | `/api/projects/:id/team/crew` | Add the feature crew |
| POST | `/api/projects/:id/team/triage` | Add the triage member |
| POST | `/api/projects/:id/team/hunter` | Add the improvement hunter |
| PUT, DELETE | `/api/members/:id` | One member |
| POST | `/api/members/:id/versions/:version/restore` | Restore a version |
| GET, POST | `/api/tasks` | Tasks |
| PUT, DELETE | `/api/tasks/:id` | One task |
| GET | `/api/tasks/:id/card` | Its board card |
| POST | `/api/tasks/:id/issue` | Turn into an issue |
| GET, POST, DELETE | `/api/board` | State, create, forget |
| POST | `/api/board/sync` | Synchronize now |
| GET, POST | `/api/runs` | List (every open run and the newest 100 finished ones; `?projectId=` counts one project's only), start |
| GET | `/api/runs/:id` | Details |
| GET | `/api/runs/:id/diff` | Changed files |
| GET | `/api/runs/:id/events` | Log stream (SSE) |
| GET | `/api/runs/:id/evidence/:evidenceId` | Screenshot |
| POST | `/api/runs/:id/stop` | Stop |
| POST | `/api/runs/:id/retry` | Retry |
| POST | `/api/runs/:id/answer` | Answer a question |
| POST | `/api/runs/:id/decision` | `approve`, `send-back`, `discard` |
| POST | `/api/runs/:id/merge` | Merge the pull request |
| PUT | `/api/runs/:id/outcome` | Mark a bug or revert |
| GET | `/api/factory` | Factory state: switch, limits, cost of the day, ids of the runs that take a place, waiting tasks with reasons |
| PUT | `/api/factory/switch` | On or off |
| PUT | `/api/factory/limits` | Limits |
| GET | `/api/routines` | Recurring work |
| PUT | `/api/projects/:id/routines/:kind` | Configure |
| POST | `/api/projects/:id/routines/:kind/run` | Run now |
| GET | `/api/checks` | Guard checks; `runningSince` is `null` for one that waits in the queue |
| PUT | `/api/projects/:id/guard` | All checks on or off |
| PUT | `/api/projects/:id/checks/:kind` | Configure |
| POST | `/api/projects/:id/checks/:kind/run` | Run now |
| GET | `/api/work` | Work of the foreman and the guard in one list: working, queued, on hold, and the five earliest planned checks; each group in the order the work is taken. `isPinned` marks queued work and work on hold whose place is fixed |
| PUT | `/api/work/order` | [Fix the order](#order-of-work) of the work that waits, `{ keys }`; answers with the new list of `GET /api/work` |
| GET | `/api/flows` | Flows |
| PUT | `/api/flows/:flow` | Save a version |
| POST | `/api/flows/:flow/restore` | Restore a version |
| GET | `/api/autonomy` | Level 2 state and conditions |
| PUT | `/api/autonomy/switch` | Global switch |
| PUT | `/api/autonomy/projects/:id` | Per project |
| GET | `/api/discovery` | Discovery settings |
| PUT | `/api/discovery/:id` | Per project |
| GET | `/api/improvements` | Proposals |
| POST | `/api/improvements/:id/answer` | Accept or reject |
| GET, PUT | `/api/container` | Container settings |
| GET | `/api/statistics` | All views |
| GET | `/api/statistics/members/:id` | One member |
| GET, POST | `/api/evaluations` | List, start |
| GET, DELETE | `/api/evaluations/:id` | One evaluation |
| POST | `/api/evaluations/:id/stop` | Stop |
| POST | `/api/evaluations/:id/resume` | Resume |
| POST | `/api/evaluations/:id/choice` | Apply a variant |
| POST | `/api/evaluations/:id/undo` | Undo the choice |
| POST | `/api/evaluations/cases` | Save a case |
| GET | `/api/evaluations/cases/draft/:runId` | Case from a run |
| PUT, DELETE | `/api/evaluations/cases/:id` | One case |
| GET | `/api/evaluations/runs/:id/transcripts/:file` | Trial transcript |
| PUT | `/api/evaluations/trials/:id/verdict` | User's verdict |

Runs of trials are read under `/api/evaluations/runs/:id`, with the same `diff`, `events` and `evidence/:evidenceId` as `/api/runs/:id`.

## Order of work

`PUT /api/work/order` replaces the whole fixed part of the queue, the foreman's and the guard's together. `keys` are the `key` values of `GET /api/work`, from the top. All other work follows in the automatic order, and so does new work, whatever its priority. An empty list restores the automatic order.

The order only says what is tried first. Limits, switches, a red gate and the order of slices hold as before, and work that cannot start does not hold up the work below it.

Keys the server does not take are left out without an error, because work may start between the user's move and the request. The answer shows what was saved.

| Key | What the server does |
| --- | --- |
| `task:`, `routine:` or `check:` of queued work | Fixed at its place |
| The same of work on hold | Left out, unless it is fixed already: then it keeps its place while it is on hold, and has to be sent again with the others |
| A planned check | Left out, unless it is fixed already, as between a restart and the first look of the guard |
| `run:`, work under way | Left out |
| Unknown or malformed | Left out |
| Repeated | Counts once, at its first place |
| A body without `keys`, with other fields, or with a key that is not a string | 422, and the saved order stays |

A key goes away for good when:

- its work starts, also by hand,
- its task leaves the Ready column or is removed,
- its recurring work is switched off or moved to a later time,
- its check does not wait after a look of the guard. After a restart the queue of the guard is empty until the first look, and the key stays until then.
