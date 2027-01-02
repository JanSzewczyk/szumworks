# Engine

Code: [apps/server/src/engine](../../apps/server/src/engine/).

## Flows

A flow is a list of steps: kind, actor (`member`, `engine`, `user`), role, gate, where a failure returns. Definitions: [constants/flow.ts](../../packages/shared/src/constants/flow.ts).

| Flow | Steps |
| --- | --- |
| `task` | prepare, baseline, build, tests, fixes, gate, review, decision, publish |
| `modules` | prepare, baseline; build, tests, fixes, module-gate per module; gate, verify, review per member, qa, decision, publish |
| `feature` | prepare, specification, spec-approval, research per member, questions, plan, plan-review, plan-approval, split |
| `dependencies`, `dev-tools` | prepare, baseline, build, fixes, gate, review, decision, publish |
| `coverage`, `dead-code`, `discovery` | prepare, report |
| `triage`, `repository` | report |

### Editing

On the edit page of a flow the user changes steps, roles, whether a verdict sends a change back, and the fix rounds (at most 10).

- Optional: `plan-review`, `qa`, `research`, `review`, `tests`, `verify`.
- Fixed: approvals, gate, check of changed files, publishing.
- Nobody who can edit code judges it.
- Every version is kept; a run keeps the version it started with. Flows are shared by all projects.

## Planning the next step

[flow.ts](../../apps/server/src/engine/flow.ts) computes the next step only from saved steps. A finished step is never planned again; an unfinished one is planned once more. Several returned steps run in parallel (research). This makes restarts safe.

## Admission

[admission.ts](../../apps/server/src/engine/admission.ts) is the single decision whether work starts, in the same transaction that starts it. A change counts against the review limit from its start.

## Members and sessions

- Who works is resolved from the team: role, module scope, default developer; a named member is not replaced.
- A run never starts when a needed member or plugin is missing.
- A session gets: the member's instructions, the project's rules read from the start commit, gate commands, harmless variables, the role's tools and listed plugins.
- The result is structured output validated against a JSON schema.
- Limits per step: cost, turns, time. A stopped session is asked to report its cost first.
- A member with base `command` runs a shell command instead of a model.

## Reproducibility

Every step stores a configuration version: members, models, limits, plugins, flow, SDK version and a digest of the server's prompts.

## Changed files

After each step the server commits the work itself and reverts every file the member was not allowed to change. This catches writes made by shell commands.

## Publishing

1. Write the feature documents and the pull request text (gate, evidence, reviews; secrets redacted).
2. Squash into one commit signed with the user's git identity.
3. Push, open the pull request.

Every part can be repeated: the commit is saved before the push, and an open pull request is found again.
