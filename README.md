# Szumworks

A local software factory built on Claude Code. Plan (in Polish): [Claude Doc](https://claude.ai/artifact/JuXnvbh4ds4393WD8mRmu7).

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

You switch the Guard on per project in the Team tab (frequencies are under Schedule). It reads GitHub through `gh` and writes nothing there; check results become tasks in the local database. The gate check fetches the main branch (`git fetch`) and runs the project's commands in a separate worktree.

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

- The project needs a GitHub remote, the task's line at level 1 or higher, and a developer and a reviewer in the team; a tester is optional. A task has one open run at a time; runs of different tasks, also in one project, are not limited and do not see each other's changes.
- Agents work in a separate worktree, signed in through `claude auth login`. They cannot push, reach GitHub or this app, or read your own checkout except its `.git` folder. On macOS the gate's commands run in a sandbox too; on other systems they do not.
- Approving pushes the branch `szumworks/<id>` and opens a pull request. Nothing is merged until you press Merge, which needs green CI or a repository without checks.
- Stopping the server interrupts a run; the next start continues from the interrupted step.

## Data

`~/.szumworks/` (change it with `SZUMWORKS_HOME`):

- `szumworks.db` – SQLite database,
- `backups/daily-*.db` – a copy once a day, the last 14,
- `backups/pre-migration-*.db` – a copy before an existing database is migrated, the last 5.

To restore: stop the app, delete `szumworks.db-wal` and `szumworks.db-shm`, replace `szumworks.db` with the chosen copy.

Other variables: `.env.example`. The `.env` file is not loaded; set them in your shell.
