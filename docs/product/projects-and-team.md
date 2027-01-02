# Projects and team

## Adding a project

1. Give a local folder, or a GitHub URL and a folder to clone into.
2. The server scans one commit and proposes modules, technologies and gate commands.
3. The user corrects the form and saves.
4. A team is proposed from the module technologies.
5. A trial gate runs in a separate worktree; the user's checkout is not touched.

Nothing is written into the project's repository at this point.

### What the scan reads

| Information | Source |
| --- | --- |
| Modules | Workspaces of `package.json`, Nx, Turbo, pnpm files, folders with `pyproject.toml`; `node_modules`, fixtures, templates, examples and test data are skipped |
| Technology | Dependencies |
| Gate commands | npm scripts (`generate:check`, `type-check`, lint, tests) or a `make check` target |
| Suggested implementer | `specs/capabilities.yml`, if present |
| GitHub repository | The `origin` remote |

### Scanning again

"Scan again" on the project page fills the form on the Configuration tab with a new scan; nothing changes until it is saved.

| Kept from the project | Taken from the scan |
| --- | --- |
| Name, lines, on/off | Modules with their technologies and gate commands |
| Values of variables (new ones are added) | Prepare command, empty without a lockfile |
| Start command and URL | Gate of the repository, only when the project has none |

## Project settings

| Setting | Use |
| --- | --- |
| Main branch | Base of runs and target of pull requests |
| Prepare command | Runs before the gate, e.g. installing dependencies |
| Gate commands | Of the repository and of each module |
| Module dependencies (`dependsOn`) | Order of work in changes across modules |
| Variables | Set for commands; only harmless ones reach an agent |
| Start command and URL | Starts the app for QA; `{port}` becomes a free port |
| Lines and levels | What the factory may do here |

Project state: `unchecked` (gate not run), `ready` (gate passed), `needs-fix` (gate failed). A missing folder is reported.

## Project page

`/projects/$projectId`; the tab is in `?tab=`.

| Tab | Content |
| --- | --- |
| Overview | What needs attention, runs in progress, a running gate, numbers of open tasks and enabled checks |
| Gate | The last result, running the gate, its steps: preparation, whole repository, modules; previous runs |
| Schedule | Guard checks and recurring work with their last and next run; "Run now" |
| Configuration | The settings form |

"Change schedule" on the Schedule tab switches checks and recurring work, sets frequencies and who does the work; each change is saved at once. The tab is marked while a check runs, or when an enabled check found a problem or could not run.

Previous runs are taken from the newest 20, without the one shown above and those still running: when, result with the failed command, commit, duration (none for an interrupted run).

The header menu scans again, switches the project off or on, and removes it.

- Off: nothing new starts and the Guard checks stop; runs under way finish and wait for the decision. The lines keep their setting. Switching drops unsaved edits in the form.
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

## Agent catalog

Reads agents and skills from local plugin marketplaces, `~/.claude` and each project's `.claude`. Shows description, tools, model, source and which members use each. The name check reports names used by projects or members that no source defines, with suggestions.
