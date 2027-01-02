# Tasks and board

## Task

Fields: project, modules, line, kind (`task`, `feature`, `slice`), title, description, acceptance criteria, priority (`high`, `medium`, `low`), optional member, `localOnly`, state.

| State | Meaning |
| --- | --- |
| `idea` | A proposal or a note |
| `ready` | Has criteria and may start |
| `doing` | A run is open, also while it waits for an answer, a limit or a free place; a planned feature stays here until its last slice |
| `review` | A change waits for the user's decision or for its merge |
| `blocked` | Its run is blocked or was stopped |
| `done` | Merged, the run found nothing to change, the issue was closed, or Guard found the problem gone |

A task becomes `ready` only after a user decision: moving it in the app or on GitHub, accepting a proposal, or approving the plan it was cut from. A task without criteria cannot be ready, in progress or in review. While a run is open, it decides the column; a discarded run or a pull request closed without merge returns the task to `idea`. "Copy prompt" builds a description for a manual Claude Code session: goal, criteria, modules, gate and developer.

A card shows its priority as an icon; its name is in the tooltip. The dashboard marks the ready tasks the same way.

The board filters by project, module, line and priority. The project is kept in the address (`?projectId=`).

## Guard

All checks are off in a new project. They are switched on the [page of the Guard](#guard-page). It reads GitHub through `gh` and writes nothing there.

| Check | Default | Priority | Finds |
| --- | --- | --- | --- |
| `dependabot` | daily | medium | Open Dependabot pull requests |
| `ci` | hourly | high | Red CI on the main branch |
| `security` | daily | high | Security alerts; the task is always local only |
| `gate` | weekly | high | A failing gate on a fresh main branch |
| `names` | daily, and when plugins change | low | Agent names that no longer exist |

- One open task per problem; it is closed when the problem is gone.
- A task the user has taken on keeps the user's text.
- The [triage](factory.md#triage) adds the cause to an open `ci` or `gate` task. The text then stays until something else breaks: another workflow, job or step of the CI, or another gate command. A new run or commit with the same failure is left to the triage.
- A check that cannot run changes nothing and is tried again after an hour.
- Runs missed during sleep are caught up once.
- Every run is recorded with its outcome (`ok`, `problem`, `unknown`) and kept for 91 days; older rows are removed when a check next runs.
- At most two checks run at once in the whole app: one gate and one of the others. The rest wait and are shown as "In the queue". Each of the two takes the first of its kind, in the order they joined unless it is [fixed](projects-and-team.md#order-of-the-queue), so a gate can start before the other checks that came earlier.

### Guard page

`/team/guard`. It has no switch for the whole app, because the Guard is switched per project.

**Overview.** A project is guarded when it is on and at least one of its checks is. Only its enabled checks count: what the others found may be long gone.

- Four numbers: guarded projects, problems, checks that wait in the queue (also those started by hand, with a link to [all the work](projects-and-team.md#work)), the next planned check. A check whose hour has passed starts soon.
- Problems by priority, each with its message and a button to its open task.
- Last results: a row per guarded project with its enabled checks, the time of the latest one and the worst result. A row opens the project's [Schedule tab](projects-and-team.md#project-page).

With no guarded project the page says why and leads to where that is changed.

**Configuration** (`?tab=config`). A row per project: a switch that turns all its checks on or off at once and keeps their frequencies, how many are on, and how often the most frequent one runs. The switch is on when any check is.

"Change" opens the dialog of the project (`?tab=config&project=<id>`), where each check is switched and gets its frequency. Saving sends only what changed, one request per check. When one is refused, the dialog stays open with the reason at that check, and only that one is sent again.

The Schedule page and the project's [Schedule tab](projects-and-team.md#project-page) show the same settings, with "Run now" and a link to the dialog.

## GitHub board

Optional. "Create a board on GitHub" makes a private `Szumworks` board (title: `SZUMWORKS_BOARD_TITLE`) and links project repositories. Needs `gh` with the `project` scope.

- Sync every minute and shortly after a change in the app; changes made while GitHub is away are sent later.
- Both sides changed the same field: GitHub wins; the old value goes to the task's history.
- `localOnly` and security tasks never leave the computer. Nothing is sent to a board that became public.
- A card added on GitHub becomes a task when its `Projekt` field names a project.
- A `ready` task whose issue text changes on GitHub goes back to `idea`.
- "Turn into an issue" publishes the shown text in the project's repository.
- Column, field and option names and the `## Kryteria akceptacji` heading are Polish in every language, because they are read back.
