# Gaps and next steps

## Next, in order

1. Run the trial tasks in a real project through the UI.
2. Check the unverified paths listed in [implementation](implementation.md#checked-against-real-services).
3. Turn on maintenance in real projects, then add evaluation cases from finished runs.

## Planned, not built

| Area | Gap |
| --- | --- |
| Tasks | No saved filter views, no drag and drop |
| Runs | No format or type check after each edit |
| Account | Only `claude auth login`; no API key or setup token; no sign-in section in Settings |
| Factory | No working hours for the Foreman |
| Team | Agent sources are read-only |
| Flows | Shared by all projects and name roles, not members |
| Gate | A step's output panel has no header, "Copy" or "Show whole output" |
| Project page | No running time on a run in progress or a running check; an outdated agent name has no "View team" link; the repository card shows "None" instead of "From GitHub" for an empty description |
| Module form | "Depends on" is a text field, not checkboxes |

## Built differently than planned

| Plan | Now |
| --- | --- |
| The board appears by itself | Created with a button |
| A skill audits the repository | The server does it |
| Whole sessions in containers | Commands in containers, the session on the host without a shell |

## Known limits

- No QA browser in contained runs.
- Evaluations and the scheduled gate check are not contained.
- Evaluation cases come only from task and module runs.
- Level 2 reads only npm lockfile version 3.
- No sandbox for gate and prepare commands on Linux.
- A budget can be exceeded by one model turn.
- An evaluation can be contaminated by a public repository's merged solution.
- The design system has no Markdown or long-text component; its timeline slows with length and its stepper lacks states.

Security limits: [security](../security/security.md#what-is-not-protected).
