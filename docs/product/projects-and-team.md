# Projects and team

## Adding a project

A dialog in three steps (`/projects/new`, over the project list):

1. **Repository.** One from the projects folder, one found by browsing, a typed path, or a GitHub URL with a folder to clone into.
2. **Modules and gate.** One commit is scanned and the setup proposed; the user corrects it. Choosing another main branch scans again and keeps the name and the lines.
3. **Lines of work.**

Saving adds the project, proposes a team from the agents of the modules and starts a trial gate in a separate worktree; the user's checkout is not touched. A new project is on; its description is set later on the Configuration tab.

Nothing is written into the project's repository at this point.

### What the scan reads

Git gives the branches, the commit, its files and the `origin` remote. A Claude session (Sonnet) reads the files of that commit and proposes the rest; it runs nothing.

| Proposed | Notes |
| --- | --- |
| Modules | Name, folder, technology, gate commands and the modules each depends on |
| Gate of the repository | What CI requires comes first, then the build tools' configuration, then the written guides |
| Prepare command, start command and URL | Empty when the repository shows none |
| Variables | Those the commands need. Only the name, unless the value is a harmless switch such as `true`; a name left without a value is not saved |
| Agents | By role (developer, tester, reviewer, QA), chosen for each module from the agent catalog and the repository's own `.claude/agents`; read-only in the form |
| Contradictions | Where the repository's files disagree about the above |

- Every value except names and agents needs a file and a quoted line. The server looks the quote up in the commit and drops the value when it is not there; it also drops folders, agents and dependencies that do not exist, and commands that publish. The proof is that the line exists, not that the model understood it.
- An icon in the field shows the file and line of a value on hover or focus, until the value is edited. They are not stored.
- Lines and levels never come from the model.
- Limits: 1.5 USD, 50 turns and 6 minutes, a second try included. The cost is written to the log and does not count towards the daily budget.
- Without an answer (signed out, usage limit, a limit above, a failure) the wizard says why and continues with what git knows and one empty module.
- Closing the dialog or choosing another branch stops the scan. A clone under way is finished, but not scanned.

### Projects folder

Set in Settings → General, or from the first step when none is set. It must be inside the home folder.

- The wizard offers the repositories directly in it that are not projects yet, the last changed first (the time of the last commit, checkout or pull).
- A GitHub URL is cloned into it unless another folder is typed.
- The folder browser (projects folder, a project's folder, "Point to folder" for a project whose folder is gone) shows folders inside the home folder only. A typed path may point anywhere, as before.

### Scanning again

"Scan again" on the project page lists how a new scan differs from the project and applies the chosen differences.

| Difference | Chosen at first |
| --- | --- |
| Prepare command, gate command, variable, module, technology or agents that are new or changed | Yes |
| Prepare command, gate command, module or app start that the scan does not find | No |
| Module dependencies | Yes, unless one would be dropped |
| Start command and URL, as one difference | Only when the project has none |

- The model is shown the current configuration, without the values of variables that may be secret, and keeps what is still right word for word.
- Never listed: names, folder, main branch, lines, on/off, description, values of existing variables, variables the scan only names.
- Modules are matched by path. A technology, an agent or a URL the scan does not find is no difference.
- A command counts as changed when the scan names the one it replaces; otherwise it is new.
- Agents are used only when a team is proposed, so accepting them changes no existing member.
- A scan without an answer is an error and proposes nothing.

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
| Automatic merging | Whether the factory merges its [one class of change](discovery-and-autonomy.md#automatic-merging) here, and after how many approvals in a row |
| Notes folder | Read by the [search for improvements](discovery-and-autonomy.md#discovery) |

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

The header and the tabs stay; each tab is a page of its own.

| Tab | Address | Content |
| --- | --- | --- |
| Overview | `/projects/$projectId` | Description, what needs attention, runs in progress with the time of their current step, a running gate, numbers (commits in 3 months, open tasks, enabled checks, latest release), activity chart, recent events, open tasks |
| Gate | `/projects/$projectId/gate` | The last result, running the gate, its steps: preparation, whole repository, modules; previous runs |
| Schedule | `/projects/$projectId/schedule` | Guard checks and recurring work with their last and next run; "Run now" |
| Configuration | `/projects/$projectId/config` | Cards: repository, modules, lines, automatic merging, looking for improvements (notes folder) |

Each thing that needs attention has a link to where it is dealt with: the run, the task, the gate, the schedule or, for an outdated agent name, the team. Only a question from the team is marked as urgent.

A gate step under way shows its running time. A finished one opens its output: the exit code, the last 15 lines, "Show whole output" (the stored end, up to 20,000 characters) and "Copy". The output of a failed step is open at once.

On the Schedule tab "Change" next to the checks leads to the project's [dialog of the Guard](tasks-and-board.md#guard-page), and next to the recurring work to its [dialog of the Foreman](factory.md#projects). A running check shows for how long; one that waits is shown as "In the queue". The tab is marked while a check runs (not while it only waits), or when an enabled check found a problem or could not run.

Previous runs are taken from the newest 20, without the one shown above and those still running: when, result with the failed command, commit, duration (none for an interrupted run).

The repository, modules and lines cards each have an edit dialog. A save reads the project again and changes only that dialog's fields. The lines card sets the levels; whether a line is on is read-only, with a link to the [dialog of the Foreman](factory.md#projects). Automatic merging and the notes folder are changed on their cards, each saved on its own. Settings holds only what applies to all projects: the switch over every project's automatic merging and the defaults.

The description is the one written in the configuration, or else GitHub's. The header links the repository and the homepage GitHub names. With the folder missing the overview has no commits, chart or events.

"Team" in the header opens the project's team, `/projects/$projectId/team`. "Add task" opens a new task on the board with the project chosen. The header menu scans again, switches the project off or on, and removes it.

Links from the overview to tasks and runs ("All runs" next to the activity chart, absent with the folder missing) open those pages narrowed to the project.

- Off: nothing new starts and the Guard checks stop; runs under way finish and wait for the decision. The lines keep their setting.
- Removal deletes the settings, team, tasks, Guard settings and gate history; the repository on disk and the runs stay. It is refused while a run is open. A running gate is waited for, by the app for up to 2 hours.

## Agents

An agent is defined once for the whole app; a member is that agent in one project, with what differs there. `/team` lists the foreman, the guard and every agent, also with no project. A row opens the page of its own.

- The line of the foreman counts the runs that take a place (working, waiting for an answer or for the limit of Claude) and the work in the queue and on hold. A run that gave its place back, such as a feature that waits for an answer, shows only on its agent. The line of the guard counts checks under way and in the queue, or names the next one.
- An agent shows its base, or its description when it has none, and the model it gets, also when that is the default.
- Its state comes from the members made from it. Shown is the first that holds: the base is missing, it waits for the user, it works. A member with a base of its own does not count for the first; an agent no member takes its base from is compared with the catalog.
- The search looks in the name, the role, and the base or the description. "From Claude" are the agents built on a subagent or a skill, "Own" the others.

### Adding an agent

"Add agent" opens a dialog over the list (`/team?dialog=add`). First comes what the agent is made from:

| Tab | What to give |
|---|---|
| Claude subagent, Claude skill | One from the [catalog](#agent-catalog), found by name or description and grouped by plugin. What is chosen is described next to the list. One that an agent is made from already is marked and can be chosen again |
| Own description | The description, which is all the agent has |
| Command | The command it runs |

- The first two have their settings in a second step, the others in the same one. The name and, when the catalog gives one the app knows, the model come from the chosen entry and follow another choice until the user changes them. The role is always asked for, because it gives the permissions.
- The catalog of the dialog has only what every project can use. Subagents and skills kept in one repository are left out.
- Files of the catalog that could not be read are counted under the list; Settings name them.
- Going back, or looking at another tab, loses nothing. Closing asks first when something was typed.
- What is left at its default follows the default later. A refused save keeps the dialog open with everything in it.
- After a save the list is open with the focus on the new agent, or on "Add agent" when a search hides it.

### Work

`/team?tab=work` shows the work of the foreman and the guard in one table. A row opens the run or, before there is one, the task; recurring work and a check without an open task open nothing.

| Rows, from the top | What they are | Last column |
| --- | --- | --- |
| Working | Runs that take a place, with their step, and checks under way | How long the step or the check takes. A run that waits for an answer or for the limit of Claude has none |
| In the queue | What starts by itself: runs that wait for a place again, checks, recurring work whose time has come, ready tasks | The pin of a row whose place is fixed |
| On hold | Ready tasks that need a change, with the reason | A link to where it can be changed, where the app can help |
| Planned | The five earliest checks, with their hour. One whose hour has passed starts soon | "To the queue" puts the check in the queue without waiting for its hour |

- Why a row waits in the queue shows on hover and focus, and on a narrow screen under its name.
- With the factory off the foreman's tasks and recurring work have the state "Factory off". The checks go on, and so does a run that has already begun.

#### Order of the queue

The user drags a row of the queue by its handle: with the mouse, by touch after a short hold, or with the keyboard (Space or Enter, the arrow keys, Escape to give up). A run that waits for a place again has no handle and stays first.

- Dropping a row fixes the order from the top down to it, for both agents, and these rows get a pin. What is below stays in the automatic order, and new work joins there.
- The pin lets go of its own row only. "Restore order" lets go of all of them, also of fixed work on hold, and shows only when something is fixed.
- The list stands still during a drag. Work that starts meanwhile leaves the queue when the row is dropped.
- The row stays where it was dropped while the order is saved. A refused save puts it back and says why.
- The order can be set with the factory off. What it changes, and when a fixed place ends: [Order of work](../architecture/api.md#order-of-work).

`/team/$agentId` shows what an agent is set to, with the defaults filled in, and the projects it works in.

- A missing base is marked at the base, by the same rule as on the list, and at each member that has it.
- The table has a row for each member made from the agent, so a project that has it twice has two. A row shows the scope, what the member has different from the agent, and one state: the base is missing, off, waiting for the user or working. A member set to a value the agent has anyway shows no difference. The row leads to the team of the project.
- "Add to project" asks for the project, the scope and, for a developer, whether it is the default one. It creates a member with no settings of its own. First comes a project that does not have the agent; one that has it can be chosen again, for other modules. The scope is not asked for in a project with one module: the member gets the whole project. When the server refuses, the dialog stays open and says why.
- "Edit" opens a dialog with everything the agent is set to, for a built-in agent too. It names the projects that get the change.
  - What the agent leaves out is shown with its default and keeps following it after a save. A value set back to the default follows it again.
  - Another role gives all its permissions back. "Change" at the base opens the same choice as for a new agent; the name and the model stay. "Back" there returns to the base it had. A missing base is marked, with the names it most likely has now.
  - Cancel and Escape ask first when something was changed; a click beside the dialog does nothing. Leaving the page does not ask.
  - A refused save keeps the dialog open with what was typed. When the agent is gone, the page says so after the dialog is closed.
- "Remove agent" is in the menu next to "Edit" and asks first. For an agent used by a project or a built-in one the same dialog says why it has to stay, and nothing can be removed.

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

- A value comes from the defaults, then the agent, then the project; the form shows which.
- Every change adds a version. Restoring an earlier one creates a newer version.
- A member whose base is gone from the catalog is marked.

### Proposed team

One member per role and agent the scan chose, covering every module it was chosen for and named after their technologies. No model is called. An agent of the app with the same role and base is reused with the name it has, whatever the technology, and a base that is gone from the catalog is left out. Projects added before the scan chose agents have none: "Scan again" finds them. A project that has members gets no proposal.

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

Their agents are built in:

- They exist from the first start, in the app's language at that moment. The verifier appears once the plugin is there.
- An agent from before, with the role and the Polish or English name of one, becomes the built-in one and keeps its settings. Of several, the one built on a subagent is taken, then the one in use, then the oldest; the others stay ordinary agents.
- They can be edited, also renamed, but not removed.
- When the plugin is installed later, its subagent becomes the base of a built-in agent with no base and the original description. Members that use it get a new version. This happens at the next start or when one of the additions is used.
- When the plugin is removed, the base stays and is marked as gone; the verifier is then not added to a project.

## Agent catalog

Reads agents and skills from local plugin marketplaces, `~/.claude` and each project's `.claude`. Shows description, tools, model, source and which members use each. The name check reports names used by projects or members that no source defines, with suggestions.
