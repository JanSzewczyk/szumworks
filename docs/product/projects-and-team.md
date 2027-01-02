# Projects and team

## Adding a project

A dialog in three steps (`/projects/new`, over the project list):

1. **Repository.** One from the projects folder, one found by browsing, a typed path, or a GitHub URL with a folder to clone into.
2. **Modules and gate.** The server scans one commit and proposes modules, technologies and gate commands; the user corrects them. Choosing another main branch scans again and keeps the name and the lines.
3. **Lines of work.**

Saving adds the project, proposes a team from the module technologies and starts a trial gate in a separate worktree; the user's checkout is not touched. A new project is on; its description is set later on the Configuration tab.

Nothing is written into the project's repository at this point.

### What the scan reads

| Information | Source |
| --- | --- |
| Modules | Workspaces of `package.json`, Nx, Turbo, pnpm files, folders with `pyproject.toml`; `node_modules`, fixtures, templates, examples and test data are skipped |
| Technology | Dependencies |
| Gate commands | npm scripts (`generate:check`, `type-check`, lint, tests) or a `make check` target |
| Suggested implementer | `specs/capabilities.yml`, if present |
| GitHub repository | The `origin` remote |

### Projects folder

Set in Settings → General, or from the first step when none is set. It must be inside the home folder.

- The wizard offers the repositories directly in it that are not projects yet, the last changed first (the time of the last commit, checkout or pull).
- A GitHub URL is cloned into it unless another folder is typed.
- The folder browser (projects folder, a project's folder, "Point to folder" for a project whose folder is gone) shows folders inside the home folder only. A typed path may point anywhere, as before.

### Scanning again

"Scan again" on the project page lists how a new scan differs from the project and applies the chosen differences.

| Difference | Chosen at first |
| --- | --- |
| Prepare command, gate command, variable, module, technology or profile that is new or changed | Yes |
| Prepare command, gate command or module that the scan does not find | No |
| Module dependencies | Yes, unless one would be dropped |

- Never listed: names, folder, main branch, lines, on/off, description, start command and URL, values of existing variables.
- The gate of the repository is listed only when the project has none.
- The suggested implementer follows the scan, also when the scan drops it.
- Modules are matched by path. Technology and profile are skipped when the scan does not recognise them.
- A command counts as changed only for the same script under another package manager, or a script that got a variant (`test` → `test:unit`). A command with extra arguments does not match its plain script.

## Project settings

| Setting | Use |
| --- | --- |
| Description | The user's own words, shown at the top of the overview; while empty, the one from GitHub |
| Main branch | Base of runs and target of pull requests |
| Prepare command | Runs before the gate, e.g. installing dependencies |
| Gate commands | Of the repository and of each module |
| Module dependencies (`dependsOn`) | Order of work in changes across modules; chosen among the other modules |
| Variables | Set for commands; only harmless ones reach an agent |
| Start command and URL | Starts the app for QA; `{port}` becomes a free port |
| Lines and levels | What the factory may do here |

Project state: `unchecked` (gate not run), `ready` (gate passed), `needs-fix` (gate failed). A missing folder is reported.

## Project list

`/projects`. A row per project: name and folder, activity of 13 weeks, the latest event (or the running gate and how long it runs), state, and a menu that switches the project off or on and removes it. The project with the latest event comes first; a running gate counts from its start, and projects without events are last, by name.

A folder inside the home folder is shown from `~`, here and on the project page.

## Activity

- Weeks start on Monday, local time; the last of the 13 is the current one.
- Commits: those of the main branch (`origin`'s, or the local one), by commit date. Tasks: those created. Checks: a check counts once per day, however often it ran.
- Bars of the list share one scale. Hovering or focusing a chart gives the numbers; there is no legend.
- Recent events: the newest 5 of commits, gate runs, created tasks and checks that found a problem or could not run. A running gate is not an event.
- A missing folder or branch gives no commits.

## Project page

`/projects/$projectId`; the tab is in `?tab=`.

| Tab | Content |
| --- | --- |
| Overview | Description, what needs attention, runs in progress with the time of their current step, a running gate, numbers (commits in 3 months, open tasks, enabled checks, latest release), activity chart, recent events, open tasks |
| Gate | The last result, running the gate, its steps: preparation, whole repository, modules; previous runs |
| Schedule | Guard checks and recurring work with their last and next run; "Run now" |
| Configuration | Cards: repository, modules, lines, automatic merging and notes folder |

Each thing that needs attention has a link to where it is dealt with: the run, the task, the gate, the schedule or, for an outdated agent name, the team. Only a question from the team is marked as urgent.

A gate step under way shows its running time. A finished one opens its output: the exit code, the last 15 lines, "Show whole output" (the stored end, up to 20,000 characters) and "Copy". The output of a failed step is open at once.

"Change schedule" on the Schedule tab switches checks and recurring work, sets frequencies and who does the work; each change is saved at once. A running check shows for how long; one waiting in the queue does not. The tab is marked while a check runs, or when an enabled check found a problem or could not run.

Previous runs are taken from the newest 20, without the one shown above and those still running: when, result with the failed command, commit, duration (none for an interrupted run).

The repository, modules and lines cards each have an edit dialog. A save reads the project again and changes only that dialog's fields. Automatic merging and the notes folder are read-only here and set in Settings → Autonomy.

The description is the one written in the configuration, or else GitHub's. The header links the repository and the homepage GitHub names. With the folder missing the overview has no commits, chart or events.

"Team" in the header opens the project's team, `/projects/$projectId/team`. "Add task" opens a new task on the board with the project chosen. The header menu scans again, switches the project off or on, and removes it.

Links from the overview to tasks and runs ("All runs" next to the activity chart, absent with the folder missing) open those pages narrowed to the project.

- Off: nothing new starts and the Guard checks stop; runs under way finish and wait for the decision. The lines keep their setting.
- Removal deletes the settings, team, tasks, Guard settings and gate history; the repository on disk and the runs stay. It is refused while a run is open. A running gate is waited for, by the app for up to 2 hours.

## Members

| Field | Notes |
| --- | --- |
| Role | Decides permissions and duties |
| Description | What this project needs from the member; added to its instructions |
| Base | `agent`, `skill`, `command` or `none` |
| Scope | Whole project or chosen modules |
| Model | `haiku`, `sonnet` or `opus` |
| Limits | Cost, turns and minutes per step. Defaults: 5 USD, 60 turns, 30 min, `sonnet` |
| Default developer | Takes a module's tasks when the task names no one |

- A value comes from the defaults, then the template, then the project; the form shows which.
- Every change adds a version. Restoring an earlier one creates a newer version.
- A member whose base is gone from the catalog is marked.

### Roles and permissions

Permissions can only be removed from a role, never added.

| Role | Read | Edit code | Edit tests | Commands | Run app | Write notes | Add cards |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Developer | ✓ | ✓ | ✓ | ✓ | | | |
| Tester | ✓ | | ✓ | ✓ | | | |
| Reviewer | ✓ | | | ✓ | | | |
| QA | ✓ | | | ✓ | ✓ | | |
| Researcher | ✓ | | | | | ✓ | |
| Architect | ✓ | | | | | ✓ | |
| Specialist | ✓ | | | | | | ✓ |

### Ready-made additions

- **Feature crew:** architect, plan reviewer, researchers and verifier; built on agents of the `sdd` plugin when installed.
- **Triage** and **improvement hunter:** specialists.

Their templates are built in:

- They exist from the first start, in the app's language at that moment. The verifier appears once the plugin is there.
- A template from before, with the role and the Polish or English name of one, becomes the built-in one and keeps its settings. Of several, the one built on an agent is taken, then the one in use, then the oldest; the others stay ordinary templates.
- They can be edited, also renamed, but not removed.
- When the plugin is installed later, its agent becomes the base of a built-in template with no base and the original description. Members that use it get a new version. This happens at the next start or when one of the additions is used.
- When the plugin is removed, the base stays and is marked as gone; the verifier is then not added to a project.

## Agent catalog

Reads agents and skills from local plugin marketplaces, `~/.claude` and each project's `.claude`. Shows description, tools, model, source and which members use each. The name check reports names used by projects or members that no source defines, with suggestions.
