# Setup

## Requirements

- Node 26 or newer, git.
- `gh`, signed in.
- Claude Code, signed in with `claude auth login` (the desktop app's sign-in does not count).
- macOS for the command sandbox.
- Optional: Docker Engine 28+ for contained runs; Chromium or Chrome for screenshots.
- For routines and features: the plugins with `code-quality:update-deps`, `typescript:coverage-gaps`, `typescript:dead-code`, and `sdd`.

## Run

```bash
npm install
```

```bash
npm start
```

Builds the web app and serves it at `http://127.0.0.1:4310`.

Development, with reload on `http://127.0.0.1:4311`:

```bash
npm run dev
```

## Environment variables

Set them in the shell; no `.env` file is loaded.

| Variable | Default | Use |
| --- | --- | --- |
| `SZUMWORKS_HOME` | `~/.szumworks` | Data folder |
| `SZUMWORKS_CLAUDE_DIR` | `~/.claude` | Where agents and skills are read from |
| `SZUMWORKS_PORT` | `4310` | Server port |
| `SZUMWORKS_BOARD_TITLE` | `Szumworks` | Title of a newly created board |
| `SZUMWORKS_DEV` | | Set by `npm run dev` |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warning`, `error` |

## Settings in the app

| Group | Content |
| --- | --- |
| General | Theme, language |
| Autonomy | Automatic merging for all projects |
| Team | Link to the configuration of the Foreman, default member limits, agent sources |
| Data | App version, data folder status |

These apply to all projects. The limits, the daily budget, the lines and recurring work of each project, and containers are set on the page of the [Foreman](../product/factory.md#limits), and the rest of what belongs to one project on its [Configuration tab](../product/projects-and-team.md#project-settings).

## First use

1. Add a project and check its gate commands.
2. Review the proposed team.
3. Write a task with criteria, move it to Ready, press Run.
4. Only then switch on the factory (Team → Foreman, `/team/foreman`), and in its configuration the lines and routines of the project.
