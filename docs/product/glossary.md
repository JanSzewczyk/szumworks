# Glossary

| Term | Meaning |
| --- | --- |
| Project | A repository registered in the app |
| Module | A part of a repository with its own technology and gate; a plain repository has one (`.`) |
| Gate | The commands that must pass: of the whole repository, then of each module |
| Agent | Defined once for the whole app: name, role, description, base, model, limits. `Template` in the code. Some are [built in](projects-and-team.md#ready-made-additions) |
| Member | An agent in the team of a project, which stores only its scope and what differs |
| Base | What an agent is built on: a Claude subagent, a Claude skill, a shell command or only its description |
| Line | Maintenance, features or discovery |
| Task | A card: title, description, criteria, modules, line, priority, state |
| Feature | A task that goes through specification and plan before code |
| Slice | A part of an approved plan with its own run and pull request |
| Run | One execution of a flow for a task or a routine |
| Flow | The ordered steps of a run |
| Step | One part of a run, done by a member, the engine or the user |
| Round | One pass of fixes after a failed verdict |
| Evidence | A test, command or screenshot the server verified for a criterion |
| Worktree | The separate checkout a run works in, on branch `szumworks/<first 8 characters of the run id>` |
| Foreman | Built-in rules that take ready tasks; no model |
| Guard | Built-in checks that create tasks from project problems; no model |
| Routine | Recurring work of a project |
| Configuration version | Members, models, limits, plugins and prompts a step ran with |
| Contained run | A run whose commands execute in Docker |
| Case | A finished run saved for evaluations |
| Variant | A change of the team that an evaluation compares with the current one |
