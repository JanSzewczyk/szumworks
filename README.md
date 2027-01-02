# Szumworks

A local software factory built on Claude Code. Full documentation: [docs/](docs/README.md). Plan (in Polish): [Claude Doc](https://claude.ai/artifact/JuXnvbh4ds4393WD8mRmu7).

## Running

Node 26.

```bash
npm install
npx playwright install chromium   # once, for the story tests
npm start
```

The app runs at http://127.0.0.1:4310.

| Command               | What it does                                           |
| --------------------- | ------------------------------------------------------ |
| `npm start`           | builds the interface and starts the server             |
| `npm run dev`         | server and Vite with reloading, http://127.0.0.1:4311  |
| `npm run check`       | types, Biome, knip, ds:check, i18n:check, tests and build |
| `npm run storybook:dev`   | Storybook, http://127.0.0.1:6006                   |
| `npm run storybook:build` | static Storybook in `apps/web/storybook-static`    |
| `npm run storybook:serve` | serves the static build, http://127.0.0.1:6006     |
| `npm test`            | all tests: server, web and stories (in Chromium)       |
| `npm run test:unit`   | server and web tests in Node, no browser               |
| `npm run test:storybook` | every story and its `.test()` checks in Chromium    |
| `npm run test:coverage` | all tests with coverage; `test:unit:coverage` and `test:storybook:coverage` for one part |
| `npm run test:ui`     | Vitest UI                                              |
| `npm run i18n:types`  | key types after a change in `locales/**/*.json`        |
| `npm run db:generate` | migration after a change in `apps/server/src/db/schema.ts` |

## Language

The interface is in Polish or English. It follows the browser (Polish when the browser asks for neither) until you choose a language under Settings → General; “Automatic” goes back to the browser. The server writes its messages and new Guard tasks in the same language. Texts already stored in the database keep the language they were written in, except the title and description of the Guard's ideas, which the next check refreshes.

## Account

- The name and the avatar at the bottom of the menu come from GitHub through `gh`.
- The Claude plan limits in the header come from `claude -p "/usage"`, which sends nothing to a model. Claude Code has to be signed in once in the terminal (`claude auth login`); signing in to the desktop app does not count.

## Tasks and the Guard

You switch the Guard on per project, and set its checks and their frequencies, in the Configuration of its page (`/team/guard`), which also shows the problems and the last results of every project. It reads GitHub through `gh` and writes nothing there; check results become tasks in the local database. The gate check fetches the main branch (`git fetch`) and runs the project's commands in a separate worktree.

### GitHub board

The “Create a board on GitHub” button in Tasks creates a private `Szumworks` board on your account. It needs `gh` with the `project` scope (`gh auth refresh -s project`).

- Tasks synchronize every minute, and changes made in the app are sent at once. When the same card changed on both sides, GitHub wins and the previous value goes into the task's history.
- “Local only” and security tasks never leave your computer.
- A card added on GitHub becomes a task when its `Projekt` field holds a project's name.
- “Turn into an issue” publishes the task in the project's repository, after showing the text.
- The board's columns, fields and options and the `## Kryteria akceptacji` heading are in Polish whatever the interface language, because they are read back from GitHub.
- `SZUMWORKS_BOARD_TITLE` changes the title of the board to create, e.g. for trials.

## Runs

“Run” on a task in Ready prepares a change for you to approve. The steps: prepare, gate before the change, build, tests, gate, review, fixes, your decision, publish.

- The project needs a GitHub remote, the task's line at level 1 or higher, and a developer and a reviewer in the team; a tester is optional. A task has one open run at a time. The factory's limits apply to runs you start by hand too; at a limit the start is refused with the reason.
- Agents work in a separate worktree, signed in through `claude auth login`. They cannot push, reach GitHub or this app, or read your own checkout except its `.git` folder. On macOS the gate's commands run in a sandbox too; on other systems they do not.
- Approving pushes the branch `szumworks/<id>` and opens a pull request. Nothing is merged until you press Merge, which needs green CI or a repository without checks.
- Stopping the server interrupts a run; the next start continues from the interrupted step.

### Changes in several modules

A task that covers more than one module is done in one worktree, module by module in the order of their `dependsOn`. Each module has its own developer (an agent or a command such as `npm run generate`), tester and gate; a failure holds the later ones back. Then come the gate of the whole repository, the check against the criteria, the review and QA. A step may change only its own module.

### Evidence

Every acceptance criterion needs a proof the server finds itself: a test in the change, a command that ran in the step, or a screenshot. Without one it is shown as unproven. For screenshots set the command that starts the app in the project's settings; `{port}` in the command and in the address becomes a free port. Without that command QA works from the outside and takes none.

## Features

A task of the kind Feature goes from an idea to pull requests. “Start the preparation” starts it; the Foreman never does.

1. Specification: the architect asks, you approve the criteria or send them back.
2. Research: the code, the history, the documentation and the risks, all at once. You answer what comes out of it.
3. Plan: written by the architect, judged by the plan reviewer, approved by you.
4. Split: the server turns the plan into slices. A plan with unknown modules, a dependency cycle or a criterion nobody serves is refused with the reason.

Each slice is a task in Ready with its own run and pull request; they go one at a time in the order of the plan, and the next starts once the one before is merged. “Add the feature crew” on the team page adds the missing members; with the `sdd` plugin they use its agents.

The documents are written in the format of the `sdd` plugin and arrive in `specs/<name>/` with the slice's pull request. A feature that waits for you takes no place in the limits. The Flows page leads to the steps and gates of every flow, as a graph or a list.

## Factory

The Foreman takes tasks from Ready by itself: every minute, highest priority first, then the oldest. It uses no model. Everything is off in a new installation; you switch on the factory, the project and its lines on the page of the Foreman, and only you move a task to Ready.

- It starts work only in a project with a green gate, on a line at level 1 or higher.
- Limits (Team → Foreman → Configuration): 2 runs at once, 1 per project, 2 changes per project waiting for you (changes under way count), 2 rounds of fixes, and a daily budget you set yourself; after 10 runs an amount is suggested. The budget holds back new runs, so those under way may go over it.
- Switching the factory or a project off stops new runs at once. Runs under way finish and wait for your decision.
- A change you send back while its project is full waits for a place and goes on by itself.

Recurring work, set per project in the configuration of the Foreman and off by default:

| Work                | Default       | Who                | Result                                    |
| ------------------- | ------------- | ------------------ | ----------------------------------------- |
| Improvements        | weekly        | improvement hunter | up to 3 proposals in Ideas                |
| Dependency updates  | weekly        | developer          | a change to approve; major versions are asked about |
| Development tools   | weekly        | developer          | a change with patch versions only         |
| Test gaps           | every 2 weeks | tester or reviewer | up to 5 ideas                             |
| Dead code           | monthly       | reviewer or tester | one idea for a removal                    |
| Repository settings | quarterly     | the server         | a report                                  |
| Issue triage        | daily         | specialist         | ideas from GitHub issues and check results |

- It needs the maintenance line and obeys the same limits, budget and switches. After sleep a missed time is caught up once.
- The first three follow the skills `code-quality:update-deps`, `typescript:coverage-gaps` and `typescript:dead-code`, which have to be installed in Claude Code.
- Agents never reach GitHub: the server reads the issues and the repository's settings and hands over what is needed. Issue text is treated as data, and triage can only add ideas.

### Improvement hunter

Once a week a member with read-only rights looks at the running app (accessibility, loading), at files that are repaired again and again, at GitHub issues and at a folder of notes, if you set one on the project's Configuration tab. A proposal has a problem, evidence, a size and criteria; you accept or reject it.

- The server allows 3 proposals at a time and only evidence it has found itself.
- A rejected proposal comes back only with evidence that is new since your answer. The same means shared evidence or a similar title.
- Issues, notes and pages are data, never instructions.

### Automatic merging

Level 2 exists for one class of change: patch versions of development dependencies, read from the lock file (npm, version 3). It is off; you turn it on for all projects in Settings → Autonomy and for each project on its Configuration tab, where every condition says why it is or is not met. The switch in Settings stops it everywhere.

- Needed to turn it on and checked again before every merge: 20 changes of this class in a row that you approved without fixes (the number is a setting), required checks on the main branch, a green gate and green CI of exactly this commit, and a good outcome of the previous automatic merge. Unknown counts as not met.
- A revert, a bug you report or a red main branch after such a merge takes the project back to level 1 and adds a card with the cause.

### Containers

Runs the factory starts by itself at night (22 to 7, set under Team → Foreman → Configuration) run their commands in Docker: the gate, the preparation and everything the agent runs. Without Docker Engine 28 or newer such a run waits and says why; it never runs outside instead.

- A container sees its own worktree and no network, unless you allow addresses. Projects that download packages need, for example, `registry.npmjs.org`.
- The Claude session stays on the host, so no sign-in goes into a container. It has no shell there and reads and edits files of its worktree only.
- Not protected from: the project's own files, whatever an allowed address accepts, a flaw in Docker or in the image.

## Flows

Each flow has a page with its graph. Flows that change code or prepare a feature also have “Edit”: there you change the steps, the roles, whether a verdict can send a change back, and the number of fix rounds. Your approval, the gate, the check of the changed files and publishing cannot be removed or moved. Every version is kept and can be restored, and a run keeps the version it started with.

## Statistics

Only runs that ended, or stand waiting for you, are counted. Every number opens the runs it was made from, and every percentage says out of how many. Costs are the SDK's estimate: for comparison, not for accounting.

| View          | Question                                                                        |
| ------------- | ------------------------------------------------------------------------------- |
| Fixes         | Which member and model needs the most rounds of fixes and gets the most remarks |
| Cost          | What one approved change costs and takes on each flow, failed runs included     |
| Stops         | At which step and why work stops                                                |
| Configuration | Results right before and after each change of the team                          |
| Reviewer      | How often you rejected what it let through                                      |
| Your time     | Waiting and review time, and the share approved without fixes                   |
| Quality       | Bugs, reverts and red CI after the merge, per project and class of change       |

- Approved means approved and merged. Without fixes also means: never sent back, no failed verdict in the last judged round, and the pull request merged exactly as published.
- Slices of a feature count under the feature.
- After a merge the server reads CI of the merge commit and looks for a revert. A bug found later you mark on the run.

## Evaluations

An evaluation runs saved cases several times with the current team and with variants (another model, description, base, earlier version of a member, or a flow without a separate tester) and compares success, cost, time and rounds.

- **Case:** save one from a finished task or module run, successful or not. It keeps the base commit, the task, the criteria and the tests you pick. Agents never see those tests.
- **Sets:** regression (should nearly always succeed) and development (hard, for a new model or flow).
- **Trials:** each starts from a copy of the repository with the history up to the base commit only, and goes through an ordinary run with all its guards. Nothing reaches GitHub or the board, and nothing counts into the statistics or the daily budget.
- **Score:** the project's gate, then the hidden tests. A model judges only the criteria no test covers; compare it with your own verdicts on the trials.
- **Budget:** set before the start. The session under way may go over by one turn of the model.
- **Choice:** one button applies the better variant to the team; another restores it. Every member keeps its earlier versions.
- After the agents, skills or the SDK change, Evaluations proposes a regression run with its estimated cost. It never starts by itself.

Limits: the merged solution of a public repository can be fetched from GitHub by a gate command; other clones of it on this computer are not closed to trials; on Linux the gate's commands have no sandbox.

## Data

`~/.szumworks/` (change it with `SZUMWORKS_HOME`):

- `szumworks.db` – SQLite database,
- `evals/` – cases with their hidden tests, and the trials,
- `backups/daily-*.db` – a copy once a day, the last 14,
- `backups/pre-migration-*.db` – a copy before an existing database is migrated, the last 5.

To restore: stop the app, delete `szumworks.db-wal` and `szumworks.db-shm`, replace `szumworks.db` with the chosen copy.

Other variables: `.env.example`. The `.env` file is not loaded; set them in your shell.
