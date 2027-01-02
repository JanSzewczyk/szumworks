# Integrations

| Tool | Used for | Needs | When missing |
| --- | --- | --- | --- |
| `git` | Worktrees, commits, push | Installed | Runs cannot start |
| `gh` | Reads for Guard, reports (also logs of failed CI steps), outcomes and the project page (description, homepage, latest release); pull requests, merge, branch deletion; board | Signed in; `project` scope for the board (`gh auth refresh -s project`) | Checks change nothing and retry; publishing waits as `waiting-github` or blocks; the project page shows a dash for the release |
| Claude Agent SDK | Every member session, the repository scan and the judge | Pinned version in [package.json](../../apps/server/package.json); `claude auth login` once in a terminal | Runs block as `signed-out`; a usage limit pauses them; a scan gives no proposal and says why |
| `claude` CLI | `auth status` and `/usage`; no model is called | On the path | Plan limits are not shown |
| Docker Engine 28+ | Contained runs | Running daemon | Such runs wait; they never run outside instead |
| Playwright Chromium or Chrome | QA screenshots; story tests | `npx playwright install chromium` | QA works without screenshots |

## Claude Agent SDK

Sessions are isolated from the user's and the repository's settings, hooks and MCP servers. Only the plugins the team's members are built on are loaded, and a run checks that they loaded. The server adds its own tools (commands in containers, the QA browser) through an in-process MCP server.

## GitHub

Only the server talks to GitHub, through the user's `gh` and git. Agents get data as text.
