# Overview

Szumworks is a local software factory built on Claude Code: a web app on the user's computer that keeps the repositories, their agent teams, tasks and runs in one place, and drives agents from a task to a pull request.

## Principles

| Principle | How it shows |
| --- | --- |
| Code decides the order, not a model | Flows are data; the server plans the next step ([engine](../architecture/engine.md)) |
| The user decides at the start and at the end | A task becomes ready only after a user decision; the user approves every change, except the one class [automatic merging](discovery-and-autonomy.md#automatic-merging) allows |
| A claim is not proof | The server runs the gate itself and looks up every piece of evidence |
| Agents never reach GitHub | The server pushes, opens and merges pull requests |
| Everything starts off | Factory, projects, lines, checks, routines and level 2 are switched on by the user |
| Every run leaves data | Configuration version, steps, cost and decisions are stored from the first run |

## The path of a task

1. A task gets a project, modules, a line and acceptance criteria.
2. The user moves it to Ready and presses Run, or the Foreman takes it.
3. The engine prepares a worktree, checks the gate, lets members build, test and review.
4. The user approves the change, sends it back or discards it.
5. The server pushes the branch and opens a pull request; the user merges it.
6. After the merge the server watches CI and reverts; the run feeds statistics and evaluations.

## Lines of work

| Line | Starts from | Result |
| --- | --- | --- |
| Maintenance | Schedule, check results, issues | A small pull request or a report |
| Features | An approved specification | Pull requests, one per slice |
| Discovery | Weekly search | Up to 3 proposals, no code |

A project sets each line on or off with a level: 0 read and report, 1 prepare a change that the user approves. Level 2 exists only for [automatic merging](discovery-and-autonomy.md#automatic-merging).

## Screens

| Screen | Route | What the user does there |
| --- | --- | --- |
| Dashboard | `/dashboard` | Sees what waits for them and whether the factory is on |
| Tasks | `/tasks` | Writes tasks and criteria; publishes them to GitHub |
| Runs | `/runs`, `/runs/$runId` | Follows steps, reads changes and evidence, decides, merges |
| Schedule | `/schedule` | Sees Guard checks and recurring work and runs them |
| Statistics | `/statistics` | Compares results |
| Evaluations | `/evaluations` | Compares team variants on saved cases |
| Flows | `/flows`, `/flows/$flowId`, `/flows/$flowId/edit` | Sees every flow and which ones differ from the built-in; reads a flow as a graph or a list; edits its steps on either of them, restores a version |
| Projects | `/projects`, `/projects/$projectId` and its `/gate`, `/schedule`, `/config` | Adds repositories; sees a project's state, activity, gate and schedule; sets modules, gate commands, the levels of lines, automatic merging and the notes folder; switches a project off or removes it |
| Team | `/team`, `/team/$agentId`, `/projects/$projectId/team` | Sees the foreman, the guard and every agent, what they do and where they work; sees the work of the foreman and the guard in one table; adds an agent to a project; manages agents, the members of a project and the agent catalog |
| Guard | `/team/guard` | Sees problems, the next check and how every guarded project stands; sets the checks per project |
| Foreman | `/team/foreman` | Switches the factory; sees what runs, what is on hold and why; sets the limits, lines and recurring work per project, and unattended work |
| Settings | `/settings` | Language, theme, projects folder, automatic merging, agent defaults, data |

The interface is Polish or English; it follows the browser until a language is chosen.

## Out of scope

Features across several repositories, creating projects from nothing, automatic merging of product code, deployments, automatic prompt improvement, public rankings.
