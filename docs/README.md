# Szumworks documentation

The source of truth for what Szumworks is, how it behaves and how it is built.

## Rules

- A change of behaviour, schema, API or limit updates these pages in the same pull request.
- The pages describe what the code does. What is planned or unproven lives only in [status/](status/).
- When a page and the code disagree, the code shows what happens today; fix the page or the code, never leave both.
- English, facts only. One fact has one home; other pages link to it.

## Map

| Area | Page | Answers |
| --- | --- | --- |
| Product | [Overview](product/overview.md) | What the app is, its principles, screens |
| | [Glossary](product/glossary.md) | What each term means |
| | [Projects and team](product/projects-and-team.md) | Repositories, modules, gate, agents, members |
| | [Tasks and board](product/tasks-and-board.md) | Tasks, Guard checks, GitHub board |
| | [Runs](product/runs.md) | From Run to a merged pull request |
| | [Features](product/features.md) | Specification, research, plan, slices |
| | [Factory](product/factory.md) | Foreman, limits, recurring work |
| | [Discovery and autonomy](product/discovery-and-autonomy.md) | Proposals, automatic merging |
| | [Statistics](product/statistics.md) | Views and how a number is counted |
| | [Evaluations](product/evaluations.md) | Cases, variants, scoring |
| Architecture | [Overview](architecture/overview.md) | Parts, processes, startup |
| | [Server](architecture/server.md) | Modules and their responsibilities |
| | [Engine](architecture/engine.md) | Flows, state, members, agent sessions |
| | [Web](architecture/web.md) | Structure, routes, data loading |
| | [Data model](architecture/data-model.md) | Tables and files on disk |
| | [HTTP API](architecture/api.md) | Endpoints |
| | [Integrations](architecture/integrations.md) | `gh`, Claude, Docker, browser |
| Security | [Security](security/security.md) | Threats, guards, sandbox, containers, limits of protection |
| Operations | [Setup](operations/setup.md) | Requirements, install, configuration |
| | [Data and troubleshooting](operations/data-and-troubleshooting.md) | Backups, restarts, why work stops |
| | [Releases](operations/releases.md) | How a version is made and where it is shown |
| Development | [Conventions](development/conventions.md) | Code rules, how to add things |
| | [Testing](development/testing.md) | Gate, test projects, CI, trial runs |
| | [Decisions](development/decisions.md) | What was chosen and why |
| Status | [Implementation](status/implementation.md) | Plan versus code, proven versus not |
| | [Gaps and next steps](status/gaps.md) | What is missing or unproven |
| | [Projects redesign plan](status/projects-redesign-plan.md) | Stages of the redesign, built or not |
| | [Flows redesign plan](status/flows-redesign-plan.md) | Stages of the redesign, built or not |
| | [Team redesign plan](status/team-redesign-plan.md) | Steps of the redesign, built or not |

## Origin

The product plan is a [Claude Doc](https://claude.ai/artifact/JuXnvbh4ds4393WD8mRmu7) (Polish, private). It states intent; these pages state the result.
