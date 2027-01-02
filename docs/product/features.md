# Features

A task of kind `feature` goes from an idea to one pull request per slice. The user starts it ("Start the preparation"); the Foreman never does.

## Preparation

`specification → spec-approval → research → questions → plan → plan-review → plan-approval → split`

| Step | What happens |
| --- | --- |
| specification | The architect asks questions and writes the specification |
| spec-approval | The user approves the criteria or sends them back |
| research | Researchers work in parallel on code, history, documentation and risks |
| questions | Open points are asked at once, at most 10; answers go into the specification |
| plan | The architect writes the plan |
| plan-review | An independent member judges it |
| plan-approval | The user approves or sends back |
| split | The server turns the plan into slices |

The split is refused, with the reason, on unknown modules, a dependency cycle or a criterion no task serves.

## Slices

Each slice is a `ready` task with its own run and pull request. Slices go one at a time in plan order; the next starts after the previous one is merged. The feature is done with its last slice.

## Documents

Specification, research, plan, tasks and review use the format of the `sdd` plugin (2.13) and reach the repository as `specs/<name>/` with the slice's pull request. Headings are English; content is in the app's language. The server writes them; agents cannot change the folder.

## Team

"Add the feature crew" adds the missing members. With the `sdd` plugin they use its agents.

A feature waiting for an answer or approval takes no place in the limits.
