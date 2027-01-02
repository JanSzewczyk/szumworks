# Evaluations

Saved cases are run several times with the current team and with variants, comparing success, cost, time and rounds.

| Term | Meaning |
| --- | --- |
| Case | A finished task or module run, successful or not: base commit, task, criteria, chosen tests. Agents never see the tests |
| Set | `regression` (should nearly always succeed) or `development` (hard, for a new model or flow) |
| Variant | Another model, description, base or earlier version of a member, an edited flow, or the team without a tester |
| Trial | One ordinary run of a case with a variant |

An evaluation compares up to 4 variants, the current team included; each does each case up to 10 times.

## Isolation

- A trial starts from a repository with history up to the base commit only: no remote, no solution.
- It runs in a second engine with its own database and checkouts; nothing reaches GitHub, the board, statistics or the daily budget.
- Before a case is usable, the project's commands check that it tells a good answer from a bad one; no model is asked.

## Score

1. The project's gate.
2. The hidden tests, in a checkout the agents never touched.
3. A model judges only the criteria no test covers; the user can set their own verdict.

Failures of the computer or connection do not count against a variant. Two failed sessions in a row stop the evaluation.

## Budget and choice

- The budget is set before the start; the session under way may exceed it by one model turn.
- One evaluation runs at a time and continues after a restart.
- One button applies a variant to the team; another restores the previous state.
- After agents, skills, plugins, prompts or the SDK change, a regression run is proposed with its estimated cost. It never starts by itself.

For known isolation limits see [security](../security/security.md#what-is-not-protected).
