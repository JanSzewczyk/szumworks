# Runs

"Run" on a ready task prepares a change for the user to approve.

`/runs` lists every open run and the newest 100 finished ones; `?projectId=`, set by the project filter, does the same for one project.

## Before a run starts

- The project has a GitHub remote.
- The task is `ready`, the project is enabled, its folder exists and it has gate commands.
- The task's line has level 1 or higher. The line and factory switches matter only for the Foreman.
- The team has a developer and a reviewer; a tester is optional.
- The task has no open run.
- The [limits](factory.md#limits) leave room. They apply to manual starts too; a refusal says why.

## Steps

`prepare → baseline → build → tests → fixes → gate → review → decision → publish`

| Step | By | What happens |
| --- | --- | --- |
| prepare | server | Worktree on branch `szumworks/<id>`, prepare command |
| baseline | server | Gate before the change; a red start blocks the run |
| build | developer | Implements the criteria |
| tests | tester | Writes independent tests; a defect stays as a failing test |
| fixes | developer | Repairs what the tests, gate, review or user found |
| gate | server | Runs the project's gate itself |
| review | reviewer | Judges the change against the criteria and project rules |
| decision | user | Approve, send back or discard |
| publish | server | Squashes, pushes and opens the pull request |

Verdicts that fail send the run back to `fixes`, up to 2 rounds (setting); then the user decides. Flows of other kinds are in [engine](../architecture/engine.md#flows).

## Changes in several modules

One worktree, module by module in `dependsOn` order. Each module has its own developer (an agent or a command), tester and gate, and a step may change only its module. A failed module holds the later ones back. Then: the gate of the whole repository, verification against the criteria, reviews, QA, decision, publish.

## Evidence

Each criterion needs a proof the server finds itself:

- a test with the given title, in a test file of the change;
- a command that ran without error in the step (reading commands and commands that hide failures do not count);
- a screenshot the server took.

Without one the criterion is shown as unproven. A screenshot or output counts only for the commit it was made on.

For screenshots the project needs a start command and URL. The server starts the changed app and gives QA a browser that reaches only that app.

## Run statuses

| Status | Meaning | User action |
| --- | --- | --- |
| `running` | A step works | Stop |
| `waiting-slot` | Waits for a place in the limits | Stop |
| `waiting-limit` | Waits for the Claude usage limit to reset | Stop, retry |
| `waiting-github` | GitHub is unreachable | Stop, retry |
| `waiting-answer` | A member asked a question | Answer, stop |
| `waiting-decision` | A change or document waits | Approve, send back, discard |
| `blocked` | Cannot go on | Retry, discard |
| `stopped` | Stopped by the user | Retry, discard |
| `published` | Pull request open | Merge, send back |
| `merged`, `closed`, `discarded`, `planned`, `reported` | Ended | |

## After publishing

- The server follows the pull request, also when it is merged or closed on GitHub.
- "Merge" needs green CI or no checks at all, and merges only the published commit (`--match-head-commit`). It squashes if the repository allows it, otherwise merges or rebases. The remote branch is deleted.
- Sending a published change back adds a second commit; nothing published is rewritten.

## Reliability

- Every finished step is saved; after a restart the run goes on from the first unfinished one.
- A Claude usage limit pauses the run; Claude and connection failures are tried up to 3 times.
- The run page shows steps, the live log, the diff, evidence, review notes, cost and the configuration version.
