# Projects redesign — plan

Mockups: https://claude.ai/artifact/NQcMJerQnDmgMm9rgeah2y
Code baseline: `c77da50`. `main` has since moved `apps/web` and `shared` into domain folders: paths below name files,
not locations; follow `CLAUDE.md`.

Order: 0 and 3 are independent, start early. 1 before any UI work.
Each code stage is its own PR with stories, `pl` + `en` texts, `npm run i18n:types` and `npm run check`.
Run `npm install` first: dependencies changed on main.

## Delivery

Stacked PRs, one per row; each branch starts from the previous one, the first from `main`.

| PR | Stage | Built in |
| --- | --- | --- |
| 1 | 0, rescan bug (and this plan) | [20](https://github.com/JanSzewczyk/szumworks/pull/20) |
| 2 | 3, check history | [22](https://github.com/JanSzewczyk/szumworks/pull/22) |
| 3 | 4a, project page: tabs, overview, switch off, removal | [24](https://github.com/JanSzewczyk/szumworks/pull/24) |
| 4 | 5, schedule tab | [25](https://github.com/JanSzewczyk/szumworks/pull/25) |
| 5 | 4b, gate history | [26](https://github.com/JanSzewczyk/szumworks/pull/26) |
| 6 | 4c, configuration and rescan | [27](https://github.com/JanSzewczyk/szumworks/pull/27) |
| 7 | 6, adding a project | [28](https://github.com/JanSzewczyk/szumworks/pull/28) |
| 8 | 7, list and activity | [30](https://github.com/JanSzewczyk/szumworks/pull/30) |
| 9 | 8, project filter | [33](https://github.com/JanSzewczyk/szumworks/pull/33) |

The open decisions at the end are settled as recommended.

## 0. Bug: rescan wipes settings

Found by reading the code, not reproduced. `project-page.tsx` takes the scan result and keeps only `name`, `lines`,
`enabled`, `env`.

- The scan returns `startCommand: ""` and `startUrl: ""`, so saving after a rescan clears both.
- The whole-repository gate is replaced by the scan's guess (a root `check` script or nothing), so a hand-written one is
  lost.

Keep the fields the scan cannot know; add tests.

## 1. Mockups

| Change | Boards |
| --- | --- |
| Overview: "Needs attention" also lists runs (question, spec / plan / change approval, blocked, stopped, red CI, ready to merge) and failed-to-run checks; approvals get their own icon. Short "In progress" list with spinners | `Przeglad-przebiegi` (new: every reason), `Przeglad-ok`, `Telefon-przeglad` |
| Schedule: second group "Recurring work" (7 routines: on/off, frequency in days, who, last run linking to the run, next run, run now; "factory off" notice) | `Harmonogram`, `Harmonogram-trwa`, `Harmonogram-nowy`, `Edycja-harmonogram` |
| Project switched off, with "Switch on" (new board) | `Projekt-wylaczony` |
| Removal blocked by an open run (new board); pending state while the gate finishes | `Projekt-usun-zablokowany`, `Projekt-usun-trwa` (new) |
| App start command and URL; whole-repository gate in the wizard | `Konfiguracja`, `Edycja-repozytorium`, `Dodaj-2-moduly`, `Dodaj-2-edycja` |
| Row with the notes folder (read-only) | `Konfiguracja` |
| Missing states: interrupted gate run, check that could not run, "project off" notice on the schedule (new boards) | `Bramka-przerwana`, `Harmonogram-blad`, `Harmonogram-wylaczony` |
| Lines: "Maintenance" described as dependencies, tests, dead code, triage; auto-merge as a read-only row | `Konfiguracja`, `Edycja-linie`, `Dodaj-3-*` |
| Sidebar: Runs, Statistics, Evaluations, Flows. Settings tabs: Factory, Autonomy | all boards, `Ustawienia*` |

Existing gate boards and the activity chart stay as they are.

## 2. Design system (`@szum-tech/design-system`)

No change. Decided by the user: no new color tokens; the chart uses existing ones: commits `primary`, tasks
`warning`, checks `success`.

Statuses need no change: `Badge` with a `Spinner` or an icon marked `data-icon="inline-start"` (running `primary`,
passed `success`, failed `error`, missing `warning`, not checked `secondary`). Stepper, Command, Dialog, AlertDialog,
Tabs, Item, Tooltip, ChartContainer, Progress, Empty already exist.

Decided by the user: statuses use `Badge`, not `Status`, although `badge.md` suggests `Status` for live state.

## 3. Check history

`checks` keeps one row per project and kind, so history cannot be backfilled.

- New table `check_runs` (project, kind, outcome, time), `npm run db:generate`.
- The scheduler writes a row after each run; keep 13 weeks.

## 4. Project page

Three PRs.

**4a. Tabs, overview, switch off, removal**

- Tabs: overview, gate, config; the schedule tab is added in stage 5. First in a search param, since then a page each
  under one layout ([Web](../architecture/web.md#routes)).
- Overview: move `features/dashboard/attention.ts` to a shared place, add `kind` to `Reason` (icon, title, button),
  call it with `projects: [project]`. "In progress" from `working()`. Runs are a section, not a fifth tab.
- The overview ships without the chart, the recent events, and the commit and release tiles: they come with stage 7.
- Switch off / on: `PUT /api/projects/:id/service` (switches only, not line levels).
- Removal: disabled with a reason while a run is open; pending while the gate finishes (`DELETE` waits for it).

**4b. Gate history**

- New `GET /api/projects/:id/gate-runs` (newest 20, no step output). Runs are already stored and not pruned.
- `GateSteps` is shared with run and evaluation views: do not restyle it for this page only.

**4c. Configuration and rescan**

- Read-only cards, one edit dialog per card, split from `ProjectForm`.
  - `PUT /projects/:id` replaces the whole project: every dialog merges into the current one.
  - Auto-merge (`GET /api/autonomy`) and notes folder (`GET /api/discovery`): first shown here and edited in
    Settings, since then edited here.
  - Custom description: new `projects.description` column.
  - The folder is a text field until the folder browser from stage 6 exists ("Wybierz", "Wskaż folder").
- Rescan dialog (`Skan-ponowny`): list the differences, apply the chosen ones. Builds on stage 0: fields the scan cannot
  know are never listed.

## 5. Schedule tab

APIs exist. Extract `CheckRow` from `schedule-page.tsx`, reuse the routines logic and "add hunter". "Run now" on a
routine opens the run. The global `/schedule` page stays. Do it right after 4a.

`CheckRow` moves from `Status` to `Badge` (`checkState` in `features/schedule/labels.ts`, variant `default` becomes
`secondary`), so the global `/schedule` page changes too. `guard-card.tsx` uses `checkState` as well. `status-badges.tsx`
already uses `Badge` and only needs the icons and the spinner.

## 6. Adding a project

- Main projects folder in the settings store (no migration), under Settings → General.
- New endpoints: repositories in that folder (without the added ones), folder browsing limited to the home folder.
  Both under `/api/`. A path typed by hand may still point outside it, as the scan accepts any path today.
- Wizard dialog with `Stepper`: repository (search, browse, GitHub URL via the existing clone), modules and gate, lines.
- `/projects/new` keeps working: the dashboard links to it.

## 7. List and activity

Needs stage 3.

- New overview endpoint: per project 13 weeks of commits on the main branch, tasks created, check days; the newest 5
  events (commits, gate runs, check runs, tasks created) for the list and the "recent events" section; gate running.
- List table, overview chart, recent events, commit tile.
- GitHub description and latest release through `gh`: separate cached request that never blocks the page.

## 8. Project filter

- `?projectId=` on `/runs` and `/tasks`, linked from the overview. `/statistics` already takes it.
- "Add task" on the project page opens a new task on `/tasks` with the project preselected.

## Open decisions

| Decision | Recommendation |
| --- | --- |
| "Tasks" in the chart means tasks created (there is no state history) | Yes |
| Auto-merge and notes folder stay edited in Settings | No: both moved to the Configuration tab, Settings keeps the switch over all projects |
| Global schedule page stays next to the project tab | Yes |
| Folder browser limited to the home folder | Yes |
