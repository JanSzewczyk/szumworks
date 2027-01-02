# Web

Code: [apps/web/src](../../apps/web/src/). The structure and import rules are in [CLAUDE.md](../../CLAUDE.md); Biome enforces them.

## Layers

`shared layer → features → app`

| Layer | Content |
| --- | --- |
| `app/` | `router.tsx`, layout, styles, fonts |
| `features/{domain}/` | `pages`, `components`, `api`, `queries`, `mutations`, `schemas`, `utils`, `constants`, `test`, `index.ts` |
| `components/ui`, `lib`, `utils`, `test` | Shared |

Slices: `autonomy`, `board`, `claude-usage`, `dashboard`, `evaluations`, `factory`, `flows`, `guard`, `projects`, `runs`, `schedule`, `settings`, `statistics`, `tasks`, `team`, `work`.

`work` has the table of what the foreman and the guard do. The table knows only the states of a row, and each state has a `tbody`; who shows it says what a row is about and what its button does: `factory` for work on hold, `guard` for problems, `WorkTab` for the list of `GET /api/work`. The same list gives the foreman's numbers on its overview and on `/team`, so they match the tab.

Only the `tbody` of the queue is a `SortableContent`, so nothing can be dropped outside it. `useWorkOrder` holds the list while a row is dragged and until the order is saved: the page shows the held list instead of the query's, which goes on refreshing. Saves go one after another, each with the whole fixed part, so the last one stays. The lines between the rows belong to the cells, because those of a collapsed table do not move with a row.

## Routes

[router.tsx](../../apps/web/src/app/router.tsx): `/`, `/dashboard`, `/tasks`, `/runs`, `/runs/$runId`, `/schedule`, `/statistics`, `/evaluations`, `/evaluations/new`, `/evaluations/$evaluationId`, `/evaluations/runs/$runId`, `/flows`, `/flows/$flowId`, `/flows/$flowId/edit`, `/projects`, `/projects/new` (the project list with the add-project dialog open), `/projects/$projectId` with `/gate`, `/schedule` and `/config`, `/projects/$projectId/team`, `/projects/$projectId/team/new`, `/projects/$projectId/team/$memberId`, `/team`, `/team/foreman`, `/team/guard`, `/team/catalog`, `/team/$agentId`, `/settings`.

`/team` lists the two built-in agents and all others; it needs no project. `?tab=work` shows the work of the two built-in agents, and `?dialog=add` opens the dialog that adds an agent. `/team/$agentId` is the page of one agent; `/team/foreman`, `/team/guard` and `/team/catalog` go before it. The team of a project used to have the same address: when there is no such agent but there is such a project, the loader leads to `/projects/$projectId/team`. `/team/$projectId/new` and `/team/$projectId/$memberId` lead to the same pages under the project. `/team/templates/new` leads to that dialog and `/team/templates/$templateId` to the page of the agent.

`/team/foreman` and `/team/guard` keep their state in the address: `?tab=overview|config`, and `&project=<id>` opens the dialog of a project over the configuration. They share the tabs, the table of projects and the dialog (`components/ui/built-in-*.tsx`, on top of `components/ui/form-dialog.tsx`, which the dialog of an agent uses too and which asks before it drops changes); their header is also the one of an agent (`components/ui/agent-header.tsx`). `useChangesForm` sends only what changed and keeps what was refused.

Adding and editing an agent is one form in two steps, `AgentFormDialog`: what the agent is made from, and its settings. A new agent starts with the first, an existing one with the second. In the list of the catalog the highlight and the choice are two things: a search moves the highlight, and only a click or Enter chooses.

`?projectId=` narrows `/tasks`, `/runs` and `/statistics` to one project; `?task=` on `/tasks` opens a task, or a new one with `task=new`.

The project's pages are children of one route. Its layout (`ProjectLayout`) keeps the header, the menu and the tabs; each tab is a page with its own loader, so an error of one page leaves the header and the other tabs usable.

A flow's page and its edit page keep their state in the address: `?view=graph|list` and `?step=<kind>`. Without `view` a window narrower than 1024 px opens the list, a wider one the graph. The graph and its stylesheet are loaded only when a graph is drawn.

On the edit page the graph and the list change one draft, which lives above the tabs and only in memory. `stepPlaces` (`features/flows/utils/flow-edit.ts`) finds where a step can be added by trying every position against `flowProblem`; it is given the steps to offer. Positions that look the same on the graph are one place. A step that cannot be removed or moved (`isOptionalStep`) has a lock on the graph, only while the draft is edited.

## Data

- TanStack Query; keys and `queryOptions` live in each slice's `api/query-options.ts`.
- Lists poll while something moves; a run's log streams over server-sent events.
- What GitHub says about a repository is a query of its own, outside the route loaders, so a page never waits for `gh`.
- Mutation hooks own invalidation, toasts and navigation.
- Forms: React Hook Form with the shared Zod schemas.

## UI

Only `@szum-tech/design-system` ([AGENTS.md](../../AGENTS.md)); `npm run ds:check` verifies. One exception: the flow graph is drawn with React Flow, with the design system's components and tokens in it ([decisions](../development/decisions.md)). Views are minimalist: no legends, status icons or decorative tooltips. Activity charts have no legend: the series are named in their tooltips.

Stories (`*.stories.tsx`) next to components are the component tests; not every component and page has one yet.
