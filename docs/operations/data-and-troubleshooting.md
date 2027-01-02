# Data and troubleshooting

## Data folder

`~/.szumworks/` (`SZUMWORKS_HOME`):

| Path | Content |
| --- | --- |
| `szumworks.db` | Database |
| `backups/daily-*.db` | Daily copy, last 14 |
| `backups/pre-migration-*.db` | Before a migration, last 5 |
| `worktrees/` | Checkouts of runs, gate runs and scans |
| `transcripts/` | Session logs and screenshots |
| `evals/` | Cases, hidden tests, trials |
| `no-access/` | Empty configuration that stands in for `gh` |

## Restore a backup

1. Stop the app.
2. Delete `szumworks.db-wal` and `szumworks.db-shm`.
3. Replace `szumworks.db` with the chosen copy.

## Restarts

Stopping the server interrupts runs; the next start continues from the interrupted step and removes leftover processes, containers and checkouts.

## Why work does not start

| Reason | Fix |
| --- | --- |
| `factory-off`, `project-off`, `line-off` | Switch it on |
| `gate-not-green` | Repair the main branch, run the gate |
| `runs`, `project-runs` | Wait or raise the [limit](../product/factory.md#limits) |
| `reviews` | Decide the waiting changes |
| `budget` | Wait for tomorrow or raise it |
| `container` | Start Docker 28+ |
| `slice` | Merge the previous slice |
| `refused` | See the task's requirements in [runs](../product/runs.md#before-a-run-starts) |

## Why a run is blocked

| Code | Meaning |
| --- | --- |
| `baseline-red` | The gate failed before the change |
| `prepare-failed`, `worktree-failed` | Check the prepare command and the repository |
| `cost-limit`, `turn-limit`, `time-limit` | The member's limit was reached |
| `signed-out` | Run `claude auth login` |
| `plugin-missing`, `team-changed` | Repair the team |
| `container-missing` | Start Docker |
| `github-failed`, `publish-failed` | Check `gh` and the remote |
| `agent-failed`, `agent-blocked`, `invalid-result`, `no-changes`, `internal` | Read the step's log, then retry or discard |

Logs go to the terminal; `LOG_LEVEL=debug` shows more.
