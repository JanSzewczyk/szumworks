# Discovery and autonomy

## Discovery

A weekly search by a read-only member. Sources: the running app (accessibility, loading), files repaired again and again, GitHub issues, and the project's folder of notes, set on its [Configuration tab](projects-and-team.md#project-page).

A proposal holds a problem, evidence, a size and criteria. The user accepts (the task becomes `ready`) or rejects it.

- At most 3 proposals wait at a time.
- Only evidence the server itself collected is accepted.
- A rejected proposal returns only with evidence new since the answer; the same means shared evidence or a similar title.
- The notes folder is refused if it holds credentials or the app's data.
- With nothing new, no model is called.

## Automatic merging

Level 2 covers one class: newer patch versions of `devDependencies`, read from `package.json` and `package-lock.json` (lockfile version 3). Anything else, other package managers included, is outside the class.

Off by default, and turned on twice: for all projects in Settings → Autonomy, and for the project on its [Configuration tab](projects-and-team.md#project-page), where each condition shows why it is or is not met. Settings also lists what was merged automatically in any project.

### Conditions of the project

Needed to turn it on, and read again before every merge. Unknown counts as not met.

| Condition | Meaning |
| --- | --- |
| `approvals` | 20 changes of the class in a row approved without fixes (setting) |
| `protection` | The main branch requires checks |
| `gate` | The project's gate is green |
| `main-ci` | CI of the main branch is green |
| `previous` | The previous automatic merge did no harm |

### Checks of the change

| Check | Fails when |
| --- | --- |
| `class` | It holds more than patch versions of development tools |
| `change-gate` | The gate is not green on exactly this change |
| `review` | Nobody on the team has judged it |
| `commit` | The pull request ends with another commit or base than checked |
| `ci` | Its CI is not green or it cannot be merged cleanly |
| `main-moved` | The main branch changed since the change was checked |

- A change the user has already commented on or decided stays theirs.
- A revert, a reported bug or a red main branch after such a merge returns the project to level 1, once per merge, and adds a card with the cause.
- One global switch stops it everywhere.
