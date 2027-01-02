# Flows redesign — plan

Mockups: https://claude.ai/artifact/Ph66Za4HLVXZ6dtuXWbNXi
Code baseline: `f5dacf8`.

One page with every flow becomes a list and a page per flow. A flow is drawn as a graph: read-only on its page, edited
on the same graph on a page of its own.

## Delivery

Stacked PRs, one per row; each branch starts from the previous one, the first from `main`.

| PR | Stage | Branch | Built in |
| --- | --- | --- | --- |
| 1 | 1, graph layout (and this plan) | `feature/flow-graph-layout` | [#29](https://github.com/JanSzewczyk/szumworks/pull/29) |
| 2 | 2, graph components | `feature/flow-graph-view` | [#31](https://github.com/JanSzewczyk/szumworks/pull/31) |
| 3 | 3, pages and routes | `feature/flow-pages` | [#34](https://github.com/JanSzewczyk/szumworks/pull/34) |
| 4 | 4, editing on the graph | `feature/flow-graph-editing` | [#35](https://github.com/JanSzewczyk/szumworks/pull/35) |

Each stage has its tests or stories, `pl` + `en` texts, `npm run i18n:types`, the docs it changes and a passing
`npm run check`. A stage fills in its "Built in" cell.

## 1. Graph layout

`features/flows/utils/flow-graph.ts`: a pure function from `FlowStep[]` to items with positions, lines and the size.
No React and no new dependency.

- The way forward is one column. A repair step stands in the lane on the right; what is sent back goes through it.
- Frames: steps repeated for each module, neighbouring verdicts that are heard together.
- Marks: start, end, "the run stops" (`returnsTo: null`), early end (`endsUnchanged`).
- It says the same as `nextSteps` in `apps/server/src/engine/flow.ts`.
- Steps that run at the same time stand side by side in a frame (`Rownolegle`). No built-in flow has such a group today,
  so the groups are an optional argument covered by tests. `isParallel` means several members in one step and is not such
  a group.
- Tests: all built-in flows, an edited flow, no overlapping items, every gate has its way back.

## 2. Graph components

- New dependency `@xyflow/react` 13. The design system has no graph component: an accepted exception. Nodes use its
  tokens and components.
- `FlowGraph`: fixed nodes, selection by mouse and keyboard, the page scrolls over the graph, labels for screen readers.
  The stylesheet of the library comes with the component.
- `StepDetails`: what the step does, who, when, gate, what happens when it does not pass.
- Texts for what each step does.
- Stories: one per shape of flow, a selected step, a group that runs at the same time.

## 3. Pages and routes

| Path | Page |
| --- | --- |
| `/flows` | List in two groups: work on tasks, recurring work. A changed flow has a badge |
| `/flows/$flowId` | Graph and details, read-only. `?step=` selected step, `?view=graph\|list`. Unknown flow: not found |
| `/flows/$flowId/edit` | The current editor with versions and restore. Only for flows that can be edited |

- `step` and `view` do not drop each other. A narrow window opens the list, with a layout that fits it.
- The graph is loaded lazily: it adds about 86 kB (gzip).
- Breadcrumbs, docs (`architecture/web.md`, `product/overview.md`, `development/decisions.md`).

## 4. Editing on the graph

- `/flows/$flowId/edit` gets the same `?view=`: the graph, and the current table as the list. Both change one draft.
- Selected step: who, gate, earlier, later, remove. Nothing selected: fix rounds and version.
- "+" stands only where a step can be added; it offers only the steps allowed in that place.
- A step that protects the code has a lock and says why it stays.
- Rules come from `flowProblem` and `utils/flow-edit.ts`; the server and the API do not change.

## Later

Not in these PRs; both need the flow model, `flowProblem` and the engine.

- Steps from other flows and steps of the user's own.
- Steps that run at the same time. Verdicts first: they do not change code. Modules at the same time need their changes
  kept apart.
