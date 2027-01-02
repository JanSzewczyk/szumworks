# Team redesign — plan

Mockups: https://claude.ai/artifact/NqbEcUBjjuMH2NUkRMwBVr
Code baseline: `001f5b8` ([#36](https://github.com/JanSzewczyk/szumworks/pull/36)).
Related: [projects redesign](projects-redesign-plan.md), called "projects plan" below. All its stages are built.

Each step is its own PR with tests or stories, `pl` + `en` texts, `npm run i18n:types`, the docs it changes and a passing
`npm run check`. A step fills in its "Built in" cell.

## Result

- "Team" in the sidebar opens one global page with all agents. It no longer redirects to the first project and works
  without any project.
- The team of one project (who works there, on which modules, with what differences) moves to the project page.
- A task, routine or check has an icon for its priority, so nobody has to read it.
- Agents are rows of a table, not cards. The foreman and the guard are rows of the same kind, in a group above.
- The work of the foreman and the guard is one table for both, in the tab "Work" of the Team page. The user can reorder its
  queue by dragging.
- The foreman and the guard each have a page with two tabs: "Overview" (the most important facts) and "Configuration". Every
  setting of theirs is there and nowhere else.

## Terms

| In the UI | In the code | Meaning |
| --- | --- | --- |
| Agent | `Template` (`member_templates`) | Defined once for the whole system. Replaces the word "template" in the UI; code names stay |
| Project team member | `Member` | An agent in a project: scope, default developer, differences (`overrides`) |
| Built-in | none | Foreman and guard: fixed rules, no model, always there |
| Base | `settings.base` | What an agent is made from: Claude subagent (`agent`), Claude skill (`skill`), own description (`none`), command (`command`) |

## Answers to the questions

| Question | Decision | Reason |
| --- | --- | --- |
| Foreman: own settings page or Settings? | Own page, tab "Configuration". Settings only links to it | Settings are for the whole app; what belongs to one built-in agent stays with it. One form per setting: `PUT` of the limits replaces the whole object |
| Does the guard redirect anywhere from Team? | No. The row opens `/team/guard`, with its overview and its configuration | Checks and frequencies are changed there, per project |
| Schedule on the project page? | Yes, its tab stays. It shows checks and recurring work and can run them; "Change" opens the configuration of the guard or the foreman for that project | The project needs to see its schedule, but a second form for the same settings would break the rule above |

## Routes

| Route | Page | Board |
| --- | --- | --- |
| `/team` | All agents and the two built-ins | `Main`, `Zespol-uwaga`, `Zespol-brak-wynikow`, `Zespol-start`, `Telefon-zespol` |
| `/team?tab=work` | Work of the foreman and the guard | `Zespol-praca`, `Zespol-praca-przeciaganie`, `Zespol-praca-spokoj`, `Zespol-praca-wylaczona`, `Telefon-praca` |
| `/team` (dialog) | Add an agent: choose the base, then settings | `Dodaj-subagent`, `Dodaj-ustawienia`, `Dodaj-od-zera` |
| `/team/$agentId` | Agent: settings, projects that use it | `Agent`, `Agent-edycja` |
| `/team/foreman` | Foreman, overview | `Brygadzista`, `Brygadzista-wylaczony`, `Telefon-brygadzista` |
| `/team/foreman?tab=config` | Foreman, configuration | `Brygadzista-konfiguracja`, `Telefon-brygadzista-konfiguracja` |
| `/team/foreman?tab=config&project=$id` | Foreman in one project (dialog) | `Brygadzista-projekt` |
| `/team/guard` | Guard, overview | `Straznik`, `Telefon-straznik` |
| `/team/guard?tab=config` | Guard, configuration | `Straznik-konfiguracja` |
| `/team/guard?tab=config&project=$id` | Guard in one project (dialog) | `Straznik-projekt` |
| `/team/catalog` | Unchanged | none |
| `/projects/$projectId/team`, `…/team/new`, `…/team/$memberId` | Team of one project | `Projekt-zespol` (as a tab) |

Redirects:

- `/team/templates/$templateId` → `/team/$agentId` (step 16); `new` → `/team` with the dialog open (step 17).
- `/team/$projectId/new` and `/team/$projectId/$memberId` → the same page under `/projects/$projectId/team`.
- `/team/$projectId` has the same shape as `/team/$agentId`: the loader looks for an agent first, then for a project, and
  redirects when it finds a project.
- `/settings?group=factory` → `/team/foreman?tab=config`.

## Delivery

Stacked PRs, one per row; each branch starts from the previous one, the first from `main`. The stages are the
numbered sections below.

| Step | Scope | Stage | Built in |
| --- | --- | --- | --- |
| 1 | This plan. `usedIn` of an agent lists members with their project | 1 | [38](https://github.com/JanSzewczyk/szumworks/pull/38) |
| 2 | Crew, triage and hunter are created as agents at server start | 1 | [39](https://github.com/JanSzewczyk/szumworks/pull/39) |
| 3 | Project team under `/projects/$projectId/team`, without a visual change | 2 | [42](https://github.com/JanSzewczyk/szumworks/pull/42) |
| 4 | `PriorityIcon` on the task list and the dashboard; priority in `WaitingTaskSchema`; priorities of checks in `shared` | 5 | [44](https://github.com/JanSzewczyk/szumworks/pull/44) |
| 5 | Foreman page with the overview and the factory switch; the dashboard only shows the state | 5 | [46](https://github.com/JanSzewczyk/szumworks/pull/46) |
| 6 | Foreman, tab "Configuration": limits and unattended work, moved from Settings | 5 | [48](https://github.com/JanSzewczyk/szumworks/pull/48) |
| 7 | Foreman configuration: table of projects and the project dialog; recurring work read-only elsewhere | 5 | [49](https://github.com/JanSzewczyk/szumworks/pull/49) |
| 8 | Guard page with the overview; a waiting check is shown as waiting | 6 | [51](https://github.com/JanSzewczyk/szumworks/pull/51) |
| 9 | Guard, tab "Configuration": table of projects and the project dialog; checks read-only elsewhere | 6 | [53](https://github.com/JanSzewczyk/szumworks/pull/53) |
| 10 | `/team` is the global list of agents and built-ins | 3 | [54](https://github.com/JanSzewczyk/szumworks/pull/54) |
| 11 | Agent page `/team/$agentId` with its projects and "Add to project" | 3 | [56](https://github.com/JanSzewczyk/szumworks/pull/56) |
| 12 | Server: the guard's queue as one array, `GET /api/work` | 8 | [57](https://github.com/JanSzewczyk/szumworks/pull/57) |
| 13 | Tab "Work" with the table, "See the queue" on both overviews | 8 | [58](https://github.com/JanSzewczyk/szumworks/pull/58) |
| 14 | Server: saved order, `PUT /api/work/order`, used by the foreman and the guard | 8 | [59](https://github.com/JanSzewczyk/szumworks/pull/59) |
| 15 | Reordering by dragging, pins, "Restore order" | 8 | [60](https://github.com/JanSzewczyk/szumworks/pull/60) |
| 16 | Editing and deleting an agent | 4 | [61](https://github.com/JanSzewczyk/szumworks/pull/61) |
| 17 | Dialog "Add agent" | 4 | [62](https://github.com/JanSzewczyk/szumworks/pull/62) |
| 18 | Tab "Team" on the project page | 7 | |

- Nothing may be missing between two steps: a setting is removed from its old place in the step that adds it to the new one,
  and a link goes to the old place until its new one exists.
- A page with one tab shows no tabs: the foreman gets them in step 6, the guard in 9, `/team` in 13.
- The open decisions at the end are settled as recommended.

## Forms

Every form uses React Hook Form with a Zod resolver, as the app does today.

- `useForm` with `zodResolver` and the schema from `shared`; a form-only schema (`features/{domain}/schemas/`) when the
  typed value differs from the saved one, like `FactoryFormSchema`; a custom resolver when the rules depend
  on data outside the form, like `memberResolver`. No `useState` for field values.
- Fields through `Controller` and `components/ui/form-fields.tsx`. A new kind of field goes there, not into a page.
- One `Controller` per field, with its error under the field. `template-page.tsx` keeps all settings in one
  `settings` field and shows its errors together at the bottom; the new agent form does not copy that.
  `settingsProblems` returns texts without a field, so the form schema names the field; the server keeps `settingsProblems`.
- A failed save goes to `root.server` and is shown with `SaveError`; the dialog stays open with the typed values.
- Switches that save at once (factory, project on / off in the tables) and the list search are not forms.

| Form | Values | Step |
| --- | --- | --- |
| Foreman limits | `FactoryFormSchema`, moved from `settings` to `factory` | 6 |
| Unattended work | `ContainerFormSchema`, moved from `settings` to `factory` | 6 |
| Foreman in a project | `ForemanProjectSchema`: the switch of each line, and on, frequency and who per routine, turned into the bodies of `ServiceSchema` and `RoutineSettingsSchema` | 7 |
| Guard in a project | `GuardProjectSchema`: `CheckSettingsSchema` per check | 9 |
| Add an agent, both steps | One `useForm` for the whole dialog with `AgentFormSchema` (built on `MemberSettingsSchema`, because the fields show the defaults): description required for "own description", reference for the other bases. Step 1 sets `base`, "Next" validates only it (`trigger`), "Back" loses nothing | 17 |
| Edit an agent | The same `AgentFields` and `AgentFormSchema`, filled from the agent | 16 |
| Add to project | Project plus `scope` and `isDefault` of `MemberInputSchema` | 11 |
| Project team member | Existing `member-form.tsx` (`memberResolver`), moved without changes | 3 |

## Configuration of the built-ins

Rule: what only the foreman or only the guard uses is changed on its page. Other pages may show it and link there.

| Setting | Where today | Where next |
| --- | --- | --- |
| Factory on / off | Dashboard (`factory-bar.tsx`) | Foreman, page header, on both tabs. The dashboard shows the state and links |
| Factory limits, daily budget | Settings → Factory | Foreman → Configuration → Limits |
| Unattended work (container, hours, hosts) | Settings → Autonomy | Foreman → Configuration: only the foreman starts runs in a container |
| Project on / off, lines on / off | Foreman card on the project team page | Foreman → Configuration → Projects: switch in the row, lines in the dialog |
| Recurring work: on, frequency, who | `/schedule` | Foreman → Configuration → project dialog |
| Guard on / off in a project | Guard card on the project team page | Guard → Configuration → Projects: switch in the row |
| Checks: on, frequency | `/schedule` | Guard → Configuration → project dialog |

Stays where it is:

- Settings: automatic merging (the engine does it after the approval), notes folder (the hunter's), member defaults.
- Project: "Switch off" in its menu (projects plan, 4a). It is a property of the project and stops the guard too; the same
  `PUT /api/projects/:id/service`.
- Project configuration: the level of a line (reports only or changes). It shows the line switches read-only, with a link.

Saving a project dialog:

- Only what changed is sent, one request per check or routine (`PUT …/checks/:kind`, `PUT …/routines/:kind`), lines in one.
  The server looks for work after each request, so the routines of a line that is being switched on go before the lines.
- A failed request leaves the dialog open, with the error at its row; the saved rows are not sent again.
- The switch of the guard in a row turns all five checks on or off, as today (`PUT …/guard`).
- "Search for improvements" without a hunter in the project shows "Add hunter" in place of the person, as the schedule does.
  It adds the hunter at once, before the dialog is saved.

## Overview of the built-ins

The first tab. Nothing is edited here except the factory switch in the header.

| | Foreman | Guard |
| --- | --- | --- |
| Four numbers; "in the queue" links to the work tab | Places taken, cost today against the budget, in the queue, on hold | Projects guarded, problems, in the queue, next planned check |
| Then | "Now": one tile per run (task, project, agent, step, time) and one dashed tile with the number of free places | "Problems": check, project, message, button to the open task (`taskId`); rows of the work table |
| Then | "On hold", with a button that helps; rows of the work table. Empty: "Nothing is on hold" | Last results per project |
| Then | Last three runs that finished or wait for a decision | |

On the guard's overview only the enabled checks of projects that are on count; such a project with at least one of them is
guarded. "In the queue" counts every waiting check, also one started by hand. A problem shows the message the server keeps (the title
of its task), not the shorter texts of the board. With no guarded project there is only the reason and a button: to the guard's
configuration, to the foreman's table when the projects are off, or to adding a project.

With the factory off the foreman's overview has a notice, and every waiting task counts as queued (see below). "Now" stays only
while runs under way finish, without the free places; "On hold" is hidden, because no reason is known.

The cost leads to the limits. A run that waits for an answer or a Claude limit keeps its place, so it is in "Now" too, with its state
in place of the step and the time. The time is that of the current step. "In the queue" also counts the runs in `waiting-slot`.

## Work of the built-ins

One table for both agents, without sections or cards, in the tab "Work" of `/team`. Columns: handle, priority, work (a task,
a routine or a check), agent, project, state, time or action. A click on a row opens the task or the run.

| Rows, from the top | State (`Badge`) | Last column | Foreman | Guard |
| --- | --- | --- | --- | --- |
| Working | `primary`, `Spinner`, the current step | Time since the start | Open runs that count against the limit | The running checks, at most two |
| In the queue, with a handle | `secondary`, clock | Pin, when set by hand | Starts by itself: due routines and ready tasks | Waiting checks, quick ones and gates together |
| On hold | `warning`, hand when it waits for the user, pause otherwise, with the reason | Button | Will not start without a change | None |
| Planned | `outline`, calendar, the hour | "To the queue" (`POST …/checks/:kind/run`) | None | Enabled checks of switched-on projects by `nextRunAt`, the first five |

- Built as one `Table` with a `TableBody` per group; only the one of the queue is a `SortableContent asChild`, so nothing can be
  dropped outside the queue and the columns stay aligned.
- Why a queued row waits is in a tooltip on its state. Below 1024 px it stands under the name, because a tooltip cannot be
  opened by touch. On hold the reason is always visible.
- Below 1024 px the agent, the project and the state text go under the name, and the first column has the icon of the state. A
  row with a handle has the handle there instead, and no text "In the queue".
- No filter by agent: dragging in a filtered list would be ambiguous.
- Nothing to show: `Empty` with "Nothing is waiting".
- A working run that waits for an answer has the hand, one that waits for the limit of Claude the pause; neither has a time.
- A planned check whose hour has passed says "soon", here, on the guard's overview and on its row on `/team`.
- With the factory off a notice names the foreman and links to its page. Its rows have the state "Factory off"; the guard's
  rows are as usual, because the factory switch does not stop checks.
- The tables on the overviews use the same rows, without the handle and the agent: `WorkTable` in the slice `features/work`. A row
  takes its state and the content of its last column from the slice that shows it. The guard's overview adds the state "problem"
  (`error`, cross) and calls the rows checks.

### Priority icon

`PriorityIcon` in `features/tasks/components`, exported from the slice. Shape and color differ, so it does not depend on color:

| Priority | Icon (`lucide-react`) | Color |
| --- | --- | --- |
| High | `ChevronsUpIcon` | `text-error` |
| Medium | `EqualIcon` | `text-warning-text` |
| Low | `ChevronDownIcon` | `text-muted-foreground` |
| None: a routine | `RepeatIcon` | `text-muted-foreground` |

- It has an `aria-label` and a `Tooltip` with the full name (`tasks:priorityNames.*`: "High priority", "Recurring work"; `priorities.*` are the
  short names for lists under a "Priority" label). No text next to it. It takes focus, so the keyboard shows the name too,
  except in the table of work, where it would be one more stop of the Tab key in every row.
- A check has the priority of the task it reports: CI, security and gate high, Dependabot medium, names low. These values are
  in `probes.ts` today: move them to one constant in `shared` used by the probes and the page. They do not change the
  guard's automatic order.
- `WaitingTaskSchema` has no priority: add it. A run gets it from its task.

### Order set by hand

- One order for the whole queue. Each agent goes through it from the top and takes the first work of its own that it can
  start. Work that cannot start is skipped.
- The agents do not compete for places. Moving a check above a task changes nothing for the task; only the order among the
  work of one agent matters.
- Without a change by the user the order is automatic: checks in the order they joined the queue, then due routines, then ready
  tasks (priority, then age). For each agent this is the same order as today. Checks found due by the same look join in the
  order they were first set up, not by their hour.
- Dropping a row fixes the order from the top down to that row, for both agents: these rows get a pin. Everything below stays
  automatic, and new work joins there, also when its priority is high.
- The pin button of a row removes only its own pin. "Restore order" removes all pins and is shown only when there is one. A
  fixed row on hold has no pin, because its last column has a button, but it counts for "Restore order".
- After a pin is removed only the server knows the automatic place, so the row moves when it answers.
- The order does not go around limits, switches, a red gate or the order of slices.
- Runs waiting for room (`waiting-slot`) come first and have no handle: they have already started and keep their place.
- With the factory off the order can still be set; the foreman uses it after switching on.
- Dragging uses `Sortable` from the design system: `SortableContent`, a handle with an `aria-label`, translated `accessibility`
  texts, which replace `getItemLabel`. It works with the keyboard and by touch. Without a `SortableOverlay`: the row itself
  moves.
- The list does not change during a drag and while the order is saved. A refused save puts the row back.

Server:

- New module `work`. `GET /api/work` returns the ready list, `WorkItemSchema`: `key`, `agent`, `kind` (task, routine, check),
  `title`, `projectId`, `priority`, `state` (working, queued, on hold, planned), `reason`, `detail`, `startedAt`, `plannedAt`,
  `isPinned`, `taskId`, `runId`, `runStatus`, `step`, `checkKind`. The server joins the work of both agents, so the order is
  defined in one place. `runStatus` and `step` are codes for the state of a working row, `checkKind` is for its button.
  `detail` is what the last refusal said. `startedAt` of a run is the start of its current step, as on the overview.
- The names of the checks are in `shared` (`checks:titles.*`), because the server needs them for `title`.
- The fixed part is saved once, as a list of keys in the settings store, key `work-order`; no migration. Keys:
  `task:<id>`, `routine:<projectId>:<kind>`, `check:<projectId>:<kind>`. Work that has a run has the key `run:<id>` and is
  never in the saved list: a routine can be due again while its earlier run is still open.
- `PUT /api/work/order` with `{ keys }`; an empty list restores the automatic order. The foreman and the scheduler read the same
  list. It answers with the new list of `GET /api/work`. Keys that cannot be fixed are left out, not refused: the rules are in
  [the API docs](../architecture/api.md#order-of-work).
- A key is removed when its work starts. Otherwise a check that runs every hour would be pinned for ever.
- Keys of tasks that left Ready, of routines that are no longer due and of removed projects are dropped too. Keys of checks that
  do not wait are dropped at the end of each look of the guard, not before: after a restart its queue is empty until its first
  look, and the order has to survive that.
- Work on hold keeps the place it has, and `isPinned` stays true: a reached budget puts every task on hold until the next day. So
  the page sends the keys of pinned rows on hold together with the queued ones, or they are lost. In the list they are below the
  queue, so their place among the sent keys is the page's choice.
- Foreman: `startRoutines` and `startTasks` are one pass over one ordered list, so that a task can go before a routine. It reads
  the order before every start, so a change counts also in the middle of a pass.
- Guard: the queue is one array with two workers: one takes the first quick check, the other the first gate. So a gate can
  start before the quick checks above it. The workers look when whoever fills the queue has finished, so the order can be
  settled before the first check starts.
- Tests: the automatic order of each agent does not change; a pinned task goes first; a pinned task on hold does not block the
  next one; a pinned check does not hold up the foreman; the pin is gone after the start and stays after a restart.

How they work, so that the page does not promise more:

- The foreman hands out work, agents do it. It looks every minute and after a change of settings, and starts as many runs
  as the limits allow. What cannot start is skipped, so the first row does not block the rest: no position numbers.
- The guard does at most two checks at once in the whole system: one quick check and one gate.

Foreman, which state a waiting task has (`HoldReason`):

| State | Reasons |
| --- | --- |
| In the queue | none, `runs`, `project-runs`, `slice`, `factory-off` |
| On hold | `reviews`, `budget`, `gate-not-green`, `line-off`, `project-off`, `container`, `refused` |

`budget` ends by itself at midnight and `refused` is tried again after 15 minutes; both stay on hold, because the user can
act sooner. With the factory off every task has the reason `factory-off` and the real one is not known: all the foreman's work
is in the queue, without reasons. Which reasons mean "on hold" is in `shared` (`isOnHold`). A reason the user can act on has a button:

| Reason | Button leads to |
| --- | --- |
| `reviews` | The change, or the project's runs when there are several, or none to decide yet |
| `line-off` | The switches of the lines; the project's configuration when the line is on and its level only reports |
| `budget` | Limits |
| `gate-not-green`, `project-off` | The project |
| `container`, `refused` | No button: Docker is started outside the app, and a refusal shows its own message |

Data:

- Foreman: `waiting` in `GET /api/factory` has the tasks in order, with reasons (texts `runs:holds.*`, already used by
  `ready-list.tsx` on the dashboard). Which open runs count against the limit is decided only on the server
  (`activeRuns` in `admission.ts`): `FactoryState` has their ids, and the rest comes from `useRuns`.
  A routine has only the `message` of its last failed start, no reason: it is in the queue, with that message when there
  is one.
- Guard: `CheckSchema` already tells them apart. `running` without `runningSince` is a waiting check, with it a running one.
  `checkState` gets the state "waiting", so the schedule stops showing "checking" for a waiting check.
- The guard's overview and its row on `/team` use the checks, the work tab only `GET /api/work`, built from the same functions.
  The foreman's overview and its row take the queue and the work on hold from `GET /api/work` too, so the rule of what is
  queued is only on the server.
  A run in `waiting-slot` is in the queue whatever its reason, also with the factory off: it goes on by itself. Its reason is
  what it waits for.
- Row on `/team`: one line, such as "2 working, 1 in the queue".

## 1. Server

- `usedIn` returns project names, one per member. Change it to members: `{ memberId, projectId, projectName }`. The list
  needs unique projects, the agent page needs links.
- Triage, hunter and the feature crew (architect, plan reviewer, four researchers, spec verifier) become templates only
  when someone adds them to a project. Create them at server start, so the list is complete from the beginning:
  - New nullable, unique column `member_templates.builtin` (key such as `architect`, `triage`), `npm run db:generate`.
  - Existing templates are matched by role and by the `pl` / `en` name. A match gets the key; its settings are not
    overwritten.
  - Several templates can match: `addCrew` compares the base too, so a team made before and after installing the `sdd`
    plugin leaves two. The key goes to the one with the agent base, then to the one in use, then to the oldest. The others
    stay as ordinary agents.
  - `addCrew`, `addHunter` and `addTriage` then look up the key instead of the name, so a renamed agent is still found.
  - When `sdd` appears later, a built-in agent that still has base `none` and its original description gets the plugin's
    agent as its base. An edited one is left alone.
  - The spec verifier is not created while the catalog lacks `sdd:spec-verifier`, as today.
  - The same runs before `addCrew`, `addHunter` and `addTriage`, so a plugin installed while the server works counts at once.
  - `Template.builtin` is the key, `null` for the user's own agents.
- An agent with a `builtin` key can be edited but not deleted: the next start would bring it back.

## 2. Project team under the project

- Move today's project team, new member and member pages to the new routes, without a visual change. Link them from the
  project page: a button in its header.
- The sidebar marks "Projects" on these pages, as their address and breadcrumbs say, also after a click on "Team", which
  led to the first project until step 10.
- The foreman card stays here until step 7, the guard card until step 9: their switches move to the new pages.

## 3. Global list and agent page

- Tabs "Agents" and "Work" in a search param (step 13).
- Two groups in one column layout: "Built-in" and "Agents". Row: role icon, name, base (or the start of the description),
  role, model, projects, state.
- Search by name, role and the line under the name (the base or the description). Filter: all / from Claude (`agent`, `skill`) / own (`none`, `command`).
- State is a `Badge` with an icon or a `Spinner`, and nothing when there is nothing to say: working, waits for you, base
  missing. Templates have no state of their own: derive it from the members (`useTeams`) and open runs by `templateId`.
  Base missing goes before waits for you, and that before working.
- Agents with the same role stand together, in the order of the roles in the form.
- The icon comes from the role. No icon or color field: in `MemberSettings` it would create a new version of every member.
- Model: a template may leave it out; then show the default from `GET` member defaults.
- Members without a template (`templateId` null) are not on this list. They keep working in their project; "Save as agent" on
  the member page creates a template from them.
- Agent page: settings read-only, table of projects with scope, differences and state, "Add to project": a small
  dialog with the project, scope and, for a developer, "default" (no board yet). It creates a member without overrides.
  A project with one module is not asked about the scope; one that has the agent can be chosen again. The page marks a
  missing base at the base too: an agent in no project has no row to show it.
- "Base missing" exists only on `Member` (`baseMissing`). For an agent without projects compare its base with the catalog.
  A member that overrides the base says nothing about the agent's.
- Removed: `no-projects.tsx`, the template list on the project team page, the project `Select`.

## 4. Adding and editing an agent

- Dialog, step 1, tabs by base: Claude subagent, Claude skill, own description, command. Subagents and skills have a search,
  groups by plugin and a preview; the ones already in the team are marked but can be chosen again.
  Clicking or Enter chooses; the highlight alone does not, because a search moves it.
- Step 2: name, role, extra instructions, model, limits, permissions. Name and model are filled from the
  catalog. Its description only stands in the preview: it says when to use the subagent, which has it already, so it is no
  extra instruction. The role is always asked for: the catalog does not have it, and a role gives permissions.
- "Own description" and "Command" have a single step. The description is required for the first one.
- The global dialog lists only entries of `catalogFor(catalog, null)`. Subagents kept in one repository can be used only in
  that project, so they are added from its Team tab.
- The catalog does not list the subagents built into Claude Code (Explore, Plan): they have no file.
- The dialog is open at `/team?dialog=add`. After a save it closes on the tab with the agents, with the focus on the new one.
- The redirect of `/team/templates/$templateId` comes with step 16, which removes the old editor; the one of `new` with step 17.
- Edit: the same form (`AgentFields`). It names the projects that get the change; `updateTemplate` already records new
  member versions and keeps the project's differences. The form shows the defaults for what the agent leaves out, and
  `agentInput` keeps it left out. "Change" at the base opens step 1 of the
  dialog above, and "Back" there returns to the base it had.
- Delete: in the menu of the agent page. Its dialog is disabled with the reason while a project uses the agent or when it is
  built-in: a disabled menu item could not give the reason by touch.
- Saved agents live in Szumworks. No `.claude/agents` file is written.

## 5. Foreman page

- Tabs "Overview" and "Configuration" in a search param. Contents: the sections above.
- `PriorityIcon` and the row of the work table, used on the overview.
- Factory switch in the header. It is off by default, so the first visit shows "Off".
- The limits and unattended work moved out of `settings` with their schemas (`limits-form.tsx`, `container-form.tsx`). Settings
  has no Factory group and has "Built-in agents" in the Team group: rows that link to the configuration
  (`Ustawienia-zespol`). Step 6 adds the foreman's row, step 7 adds "projects" to its description, step 9 the guard's row.
- What is typed in "Configuration" and not saved stays when the tab changes.
- Recurring work becomes read-only on `/schedule` and on the project's schedule tab, with "Run now" and "Change" (opens the
  project dialog). `ScheduleDialog` edits checks and recurring work together today: its recurring part moves to the dialog of
  the foreman here, the checks to the one of the guard in step 9, and then it is removed.
- The ids of active runs in `FactoryState`, in place of their number, which nothing used.
- Remove `foreman-card.tsx`.

## 6. Guard page

- The same two tabs. Includes the state "waiting" of a check. New slice `features/guard`; the header and the tiles are shared with
  the foreman's page (`components/ui/agent-header.tsx`, `stats.tsx`).
- Checks become read-only on `/schedule` and on the project's schedule tab, with "Run now" and "Change" (opens the project
  dialog).
- Checks are off in a new project; the dialog starts from `DEFAULT_INTERVALS`, which the server gives for a check that was never set.
- The table and the dialog are the foreman's: `components/ui/built-in-projects.tsx`, `built-in-project-dialog.tsx` and
  `interval-row.tsx`; `useChangesForm` and `saveEach` in `utils/` send the changes of both.
- Columns of the table: how many checks are on, and the shortest frequency among them ("most often").
- `/schedule` and the project's schedule tab share one table of checks (`checks-table.tsx`), as they do for recurring work.
- Remove `guard-card.tsx`.

## 7. Team tab on the project page

- Fifth tab, after the gate (today: overview, gate, schedule, config). Every tab is a page under the project's layout, so
  `/projects/$projectId/team` moves into it and keeps its address. Table with the same row as the global list, plus scope and
  differences. Member pages stay at `/projects/$projectId/team/$memberId`.
- "Add agent" offers the global agents first, then this repository's own subagents. Crew, triage, hunter and the team proposal
  keep their actions.
- Remove `member-card.tsx` and the button "Team" in the
  project header, which leads to the team until then.

## 8. Work tab

- Tab "Work" on `/team`, for both agents: `GET /api/work`, the table, then the order (`PUT /api/work/order`) with handles
  and pins. The server part of the order came in step 14, the handles and pins in step 15.
- "See the queue" on both overviews.

## Updates elsewhere

| Place | Change | Step |
| --- | --- | --- |
| Project configuration, lines | Line switches read-only, with a link to the foreman; the level stays editable | 7 |
| `router.tsx`, `breadcrumb-trail.ts` and its test | New routes and redirects, search params | 3, 5, 8, 10, 11, 13, 16, 17, 18 |
| Links to `/team/$projectId` (`routine-member.tsx`, `project-schedule.tsx`, `project-overview.tsx`, `catalog-page.tsx`, `member-card.tsx`, `member-page.tsx`) | Lead to the project team | 3 |
| `template-page.tsx` | Replaced by the agent page and the dialog | 11, 16, 17 |
| `factory-bar.tsx` | No switch: state and a link to `/team/foreman` | 5 |
| Texts "turned off on the dashboard" (`schedule:factoryOff`, `team:foreman.factoryOff`) | Name the foreman's page | 5 |
| `settings:discovery.hint` ("you turn it on in the Schedule") | Name the foreman's page | 7 |
| `settings-group.ts`, `settings-page.tsx` | Factory group removed, old address redirected, "Built-in agents" in the Team group with the foreman's row | 6 |
| `built-in-section.tsx` in Settings | "projects" in the foreman's description; the guard's row | 7, 9 |
| `ready-list.tsx` on the dashboard | `PriorityIcon` before the title | 4 |
| `tasks-page.tsx` | `PriorityIcon` instead of the priority `Badge`; remove `PRIORITY_VARIANTS` | 4 |
| `checkState`, `scheduleMark` (the mark on the schedule tab) | State "waiting"; a check that only waits does not mark the tab as running | 8 |
| `schedule-page.tsx`, `schedule-tab.tsx`, `routines-table.tsx`, `schedule-dialog.tsx` | Read-only settings, "Change" link | 7, 9 |
| `dashboard-page.tsx`, `guardOffHint` | Link and text → `/team/guard?tab=config` | 9 |
| `team.json` and the other web texts, `errors.json` in `shared` (`pl`, `en`) | "Wzorzec" / "Template" → "Agent" | 10 |
| Documentation in `docs/` | The pages about what the step changes | each |

## Open decisions

| Decision | Recommendation |
| --- | --- |
| Create the crew, triage and hunter as agents at start, before any project uses them | Yes |
| Built-in agents cannot be deleted, only edited | Yes |
| The factory switch leaves the dashboard | Yes: it is the foreman's configuration. The dashboard keeps the state and one click to it |
| Project schedule and `/schedule` only show and run, without editing | Yes: otherwise the same setting has two forms |
| New high-priority work joins below the pinned rows | Yes: otherwise the order set by hand would change by itself |
| The guard's manual order is kept after a restart | Yes: it is in the same saved list as the foreman's |
| Automatic merging stays in Settings | Yes: the foreman does not merge |
| Agents created here are not exported to `.claude/agents` | Yes, a separate feature if needed |

## Log

| Date | Change |
| --- | --- |
| 2027-01-02 | First version: mockups, routes, stages |
| 2027-01-02 | Forms: React Hook Form with Zod, list of forms by stage |
| 2027-01-02 | Work of the built-ins: now, queue, on hold; guard API tells running from waiting |
| 2027-01-02 | Built-ins: tabs "Work" and "Configuration", all their settings moved to their pages; new boards |
| 2027-01-02 | Built-ins: third tab "Overview"; "Work" is a list reordered by dragging, with the order saved on the server |
| 2027-01-02 | "Work" is one table per agent instead of cards, sections and two columns; priority icons |
| 2027-01-02 | One work table for both agents, in a tab of the Team page; the built-ins' pages lose the tab "Work"; one saved order; stage 8 |
| 2027-01-02 | Split into 18 stacked steps; baseline moved to #36: the project pages and `runningSince` of a check already exist |
