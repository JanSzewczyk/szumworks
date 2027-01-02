# Implementation status

As of 2027-01-02, commit `190902a`.

All seven stages of the plan are in `main`. Most of their "done when" criteria need real use and are not yet met. The plan foresaw starting a stage after the previous one had proven itself; they were built back to back.

| Stage | Delivered | Pull requests | Still needed |
| --- | --- | --- | --- |
| 1 Projects and teams | Projects, teams, agent catalog | [1](https://github.com/JanSzewczyk/szumworks/pull/1) | Real projects in daily use |
| 2 Tasks and checks | Tasks, Guard, schedule, dashboard, GitHub board | [3](https://github.com/JanSzewczyk/szumworks/pull/3), [4](https://github.com/JanSzewczyk/szumworks/pull/4) | Real use of Guard and the board |
| 3 Task to pull request | Runs, evidence, publishing, merge | [13](https://github.com/JanSzewczyk/szumworks/pull/13) | 10 trial tasks in a real project |
| 4 Factory | Foreman, limits, routines | [14](https://github.com/JanSzewczyk/szumworks/pull/14) | Maintenance running in 3 projects |
| 5 Features | Specification to slices, several modules, QA | [15](https://github.com/JanSzewczyk/szumworks/pull/15) | 3 real features |
| 6 Measuring | Statistics, evaluations | [17](https://github.com/JanSzewczyk/szumworks/pull/17) | First 20 evaluation cases |
| 7 Discovery and autonomy | Proposals, level 2, editable flows, containers | [18](https://github.com/JanSzewczyk/szumworks/pull/18) | 20 approvals before level 2 can be turned on |

`npm run check` passes on this commit (920 tests).

## Checked against real services

### Real GitHub

One single-module task (team, run, approval, pull request, CI, merge, cleanup) passed on a temporary private repository, on commit `c77da50`, driven through the API, not the UI.

### Real model

From the pull request descriptions, on throwaway repositories, before the refactor of [19](https://github.com/JanSzewczyk/szumworks/pull/19):

| Stage | What ran |
| --- | --- |
| 3 | Run to merge, and a question answered in the same session |
| 4 | Two dependency updates, one started by the Foreman |
| 5 | Two features and a change in two modules, with a stand-in for GitHub |
| 6 | One tiny evaluation, 2 variants × 2 trials |
| 7 | A discovery run, a contained run and container isolation |

## Not yet checked

- On real GitHub: automatic merging, features and changes in several modules, turning a board draft into an issue, the repository audit, red CI, a protected main branch.
- With a real model: documentation research, test gaps, dead code, triage, the major-update question, a restart during research.
- A contained run losing Docker midway.
