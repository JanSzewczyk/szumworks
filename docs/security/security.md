# Security

The app runs code written by a model on the user's computer, with the user's repositories and accounts nearby.

## Threats

- Text from issues, notes and web pages steering an agent (prompt injection).
- A change that reads credentials or reaches outside its checkout.
- A web page in the user's browser calling the local API.
- An agent approving or publishing its own work.

## HTTP

- Listens on `127.0.0.1` only.
- `Host` must be `127.0.0.1` or `localhost` with the app's port (DNS rebinding).
- On `/api/`, `Origin` must be local and `Sec-Fetch-Site` `same-origin` or `none`.
- The UI cannot be framed.
- Folder browsing (`/api/folders`) and the projects folder show only folder names inside the home folder: a path that leaves it by `..` or by a link is refused, links leading outside are not listed, hidden folders are not listed. It limits what the API lists, not what can be added: a typed path may be anywhere.

## Agent sessions

| Guard | Rule |
| --- | --- |
| Settings | No user or repository settings, hooks or MCP servers; `permissionMode: dontAsk` |
| Tools | Only the role's; no subagents or web. Every call is decided by a `PreToolUse` hook that blocks on failure |
| Reads | `Read`, `Glob`, `Grep`: only the worktree and plugin folders |
| Shell reads | The sandbox denies the data folder, the project (except `.git`) and credential folders; other files stay readable |
| Writes | Only the modules in scope; testers only test files |
| Protected files | `.github/workflows/`, `.claude/`, `.git/`, `.env*`, `.mcp.json` are never changed |
| Publishing | `gh`, `git push`, `git remote`, `git credential` are refused |
| Shell | SDK sandbox, which must be available; network only to `registry.npmjs.org`, `registry.yarnpkg.com`, `pypi.org`, `files.pythonhosted.org`; no local ports |
| Environment | Variables that look like credentials are removed; git and `gh` are signed out; only harmless project variables |
| Afterwards | The server reverts every forbidden change before committing |

### Repository scan

Reads a repository before the user has accepted anything from it.

- The session gets only `Read`, `Glob` and `Grep`, no plugins and no project variables, in a temporary checkout of the scanned commit that is removed afterwards, also after a crash.
- Evidence is checked against the commit and not the checkout, so a link cannot lead out of it.
- The configuration of a project that is scanned again is shown with its secrets masked. Values of variables are returned only when harmless.
- A repository can still propose a harmful command with a true quote. Commands that publish are dropped; the others are shown before the project is saved, and none runs before that.

## Project commands

The prepare and gate commands execute code an agent has just written.

- **macOS:** `sandbox-exec`. Denies writes to the home folder (package caches excepted), the project and the data folder; denies reads of the project (except `.git`), the data folder and credential folders (`.ssh`, `.aws`, `.config/gh`, `.claude`, Keychains and others); denies the app's own port.
- **Network:** otherwise open.
- **Variables:** all project variables, without the server's credential variables.
- **Linux and other systems:** gate and prepare commands have no sandbox.

## Containers

Runs the Foreman starts between 22:00 and 07:00 ([setting](../product/factory.md#unattended-work)) run commands in Docker.

- One container per command: read-only root, no capabilities, no new privileges, 4 GB memory, 2048 processes.
- Only the worktree is mounted; Docker is called with an empty configuration.
- No network, except through a gateway to allowed hosts (ports 80 and 443, at most 30 hosts, private and local addresses refused).
- The Claude session stays on the host, has no shell and no sign-in enters a container.
- The image is pinned by digest.

## Untrusted text

- Issue, note, page and CI log content is handed over as data; prompts are sent verbatim.
- Hidden characters and comments are stripped from proposed cards and documents.
- A ready task whose issue text changes returns to `idea`.

## QA browser

The browser belongs to the server, uses an empty profile and goes through a proxy that reaches only the started app. WebRTC and name lookups that would bypass it are off.

## Publishing

Only the server publishes, after the user's approval or under [level 2](../product/discovery-and-autonomy.md#automatic-merging). Secrets are redacted from results and pull request text. Local-only and security tasks are never uploaded.

## Costs

Per-step limits (cost, turns, time), a daily budget and an evaluation budget. A session stops between model turns, so the last turn can exceed a budget.

## What is not protected

- Any local program can call the API.
- Without macOS, gate and prepare commands run agent-written code unsandboxed outside containers.
- An agent's shell can read files outside the data folder, the project and the credential folders.
- On macOS, gate commands can reach the network.
- Contained runs: the project's own files, whatever an allowed host accepts, flaws in Docker or the image.
- Evaluations: a gate command can fetch a public repository's merged solution; other clones on the computer stay readable.
