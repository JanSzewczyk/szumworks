# Factory

## Foreman

Built-in rules, no model. Every minute it tries routines first, then ready tasks by priority, then age. Features are excluded; their slices are not.

It starts work only when the factory, the project and the line ([Projects](#projects)) are on, the project gate is green, the limits leave room, and Docker is there when the run must be [contained](../security/security.md#containers). Work that changes code also needs line level 1 or higher; reports run at level 0. Work refused for another reason is tried again after 15 minutes.

Switching the factory or a project off stops new runs of the Foreman at once; runs under way finish and wait for the decision. A run started by hand (also "Run now") ignores the factory switch but obeys the limits.

### Page

`/team/foreman` has the switch of the factory, off by default, above two tabs: the overview and the [configuration](#limits) (`?tab=config`), with the limits, the [projects](#projects) and [unattended work](#unattended-work).

The overview shows:

- places taken, today's cost against the budget, work in the queue and on hold,
- the runs that take a place, and how many places are free,
- the tasks on hold, each with its reason and, where the app can help, a link to where it can be changed,
- the last three runs that finished or wait for the user's decision.

| State of waiting work | What it is |
| --- | --- |
| In the queue: starts by itself | Ready tasks that wait for a place or an earlier slice, recurring work whose time has come, runs sent back that wait for a place |
| On hold: needs a change | Ready tasks with any [other reason](../operations/data-and-troubleshooting.md#why-work-does-not-start) |

With the factory off the other reasons are not known, so every task counts as queued.

## Limits

Foreman → Configuration (`/team/foreman?tab=config`).

| Limit | Default |
| --- | --- |
| Runs at once | 2 |
| Runs per project | 1 |
| Changes per project waiting for the user (changes under way count) | 2 |
| Rounds of fixes | 2 |
| Daily budget | none; an amount is suggested after 10 runs |

- The budget holds back new runs, so runs under way may exceed it.
- Publishing never waits for a place.
- A change sent back while its project is full waits and goes on by itself.

## Projects

On the same tab: a row per project with its switch, the lines that are on and how many of the seven [routines](#recurring-work) are. Switching a project off stops its Guard checks too.

"Change" opens the project's dialog, which has an address of its own (`?tab=config&project=$projectId`; an unknown project leads to the tab): the switches of the lines, and for each routine whether it is on, how often it runs and who does it. The [level of a line](projects-and-team.md#project-page) is set in the project.

- Only what changed is saved, one request per routine and one for the lines. A routine of a line that is being switched on is saved before the line, so that the Foreman does not start it with the old settings.
- What could not be saved stays in the open dialog with the reason at its row; the rest is saved and is not sent again.
- "Search for improvements" without a hunter in the project offers "Add hunter", which adds one at once.

## Unattended work

On the same tab: whether runs the Foreman starts in the given hours (22 to 7 by default) run in a [container](../security/security.md#containers), and the addresses they may reach. The same hour in both fields means the whole day. No address closes the network, so a project that downloads packages cannot be prepared.

## Recurring work

Set per project in the [dialog of the Foreman](#projects); all off by default. The Schedule page and the project's [Schedule tab](projects-and-team.md#project-page) show it, with "Run now" and a link to the dialog. `discovery` belongs to the discovery line, the others to the maintenance line; the Foreman's switches and the limits apply. A time missed during sleep is caught up once.

| Routine | Default | Who | Skill | Result |
| --- | --- | --- | --- | --- |
| `discovery` | 7 days | improvement hunter | audit skills | Up to 3 [proposals](discovery-and-autonomy.md#discovery) |
| `dependencies` | 7 days | developer | `code-quality:update-deps` | A change; major versions are asked about |
| `dev-tools` | 7 days | developer | | A change with patch versions only |
| `coverage` | 14 days | tester or reviewer | `typescript:coverage-gaps` | Up to 5 ideas |
| `dead-code` | 30 days | reviewer or tester | `typescript:dead-code` | One idea for a removal |
| `repository` | 91 days | server, no model | | A report on repository settings |
| `triage` | 1 day | specialist | | Ideas from issues and check results |

Available intervals: 1, 7, 14, 30, 91 days. The named skills must be installed in Claude Code.

Issue text is data: the server reads it and hands it over, and triage can only add ideas.

For checks without a model see [Guard](tasks-and-board.md#guard).
