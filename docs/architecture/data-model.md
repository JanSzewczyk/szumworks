# Data model

SQLite (WAL, foreign keys on). Schema: [db/schema.ts](../../apps/server/src/db/schema.ts); migrations in [drizzle/](../../apps/server/drizzle/).

## Tables

| Area | Tables |
| --- | --- |
| App | `settings`, `process_groups` |
| Projects | `projects`, `modules`, `gate_runs` |
| Team | `member_templates`, `members`, `member_versions`, `config_versions` |
| Tasks and board | `tasks`, `task_history`, `cards` |
| Features | `features`, `documents` |
| Checks and routines | `checks`, `check_runs`, `routines`, `routine_cards` |
| Runs | `runs`, `run_steps`, `run_events`, `run_costs`, `run_evidence`, `run_questions`, `run_decisions`, `run_outcomes`, `review_notes` |
| Factory | `flow_versions`, `autonomy`, `automatic_merges`, `discovery`, `improvements` |
| Evaluations | `eval_cases`, `evaluations`, `eval_trials` |

## Design choices

- Runs outlive tasks, members and projects: they hold plain ids and snapshots, so statistics stay complete.
- A member's scope and module paths are plain values.
- `member_templates.builtin` is the unique key of a built-in agent, `null` for one the user made. Code finds a built-in agent by it, never by the name.
- `settings` holds, by key, what has no table of its own, e.g. the projects folder (`projects-folder`) and the order of work set by hand (`work-order`, a list of [keys](api.md#order-of-work)).
- `modules.agents` holds the agents the scan chose, by role; a proposed team is built from them. Where the scan read a value is not stored.
- `cards` has no foreign key: a removed task must still be removed from the board.
- `checks` holds the last run of a check, `check_runs` every run; the rows go with their project.
- The queue of the guard is only in memory. A restart empties it, and the first look fills it from `next_run_at`. A planned check that was cut short is still due; one started by hand is lost, and with it its place in `work-order`.
- `run_costs` is what the daily budget reads.
- Trials live in a separate database inside `evals/`.

## Files

See [data and troubleshooting](../operations/data-and-troubleshooting.md#data-folder).
