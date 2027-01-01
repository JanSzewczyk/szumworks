<!-- BEGIN @szum-tech/design-system -->
## UI: @szum-tech/design-system

Build all UI with `@szum-tech/design-system`.

1. Before UI work, use the `implement-design` skill (plugin `design@szum-tech`).
2. Before using a component, read `node_modules/@szum-tech/design-system/agent/index.md` and the component's file in `agent/components/`.
3. Import only from `@szum-tech/design-system` and its public subpaths. Do not build your own version of a component that exists.
4. Colors, typography and radius only from the tokens and utilities in `agent/foundations.md`: no hex, no Tailwind palette colors, plain `rounded`.
5. There are no `Box`, `Flex`, `Stack`, `Text` or `Heading` components: lay out with Tailwind `flex` / `grid` and `gap-*`, style text with `text-heading-*` and `text-body-*`.
6. A component or variant is missing: stop and describe what is missing instead of working around it.

A UI task is done when `npm run ds:check` passes.
<!-- END @szum-tech/design-system -->
