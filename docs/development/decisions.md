# Decisions

Add a row when a choice closes off alternatives.

| Decision | Why |
| --- | --- |
| Local web app on `127.0.0.1` | Repositories and sign-ins stay on the computer |
| One version for the whole app, in the root `package.json` | The parts start from one clone and are never released apart |
| Releases are pushed to `main` with a deploy key that bypasses its ruleset | The version and the changelog are in the repository; only this key is excepted, not a user or every workflow |
| SQLite in one file | One user, simple backup and restore |
| Node native TypeScript for server and `shared` | No build step |
| Flows are data, the server plans steps | Code decides the order; restarts continue from saved steps |
| The server alone uses git and GitHub | Agents hold no credentials and cannot publish their own work |
| The server runs the gate and verifies evidence | An agent's claim is not proof |
| One admission function for all starts | Buttons, Foreman and routines cannot disagree on limits |
| Foreman without a model | Predictable and free |
| Sessions ignore user and repository settings | Same behaviour everywhere; a repository cannot add hooks |
| Pinned Agent SDK, stored configuration versions | Results can be compared |
| Runs keep snapshots instead of foreign keys | History survives deletions |
| Evaluations in a second engine | Same guards, no effect on real data |
| One narrow class for automatic merging, read from files | Verifiable without trusting a model |
| A model reads a repository that is added; code checks its evidence | Fixed rules knew a few npm scripts and Python tools, missed CI and aged. The price is a paid scan that can fail |
| Agents chosen by the scan instead of technology profiles | A list of technologies in the code ages the same way |
| Repository audit by the server, not a skill | A list of settings needs no judgement; agents do not reach GitHub |
| Contained runs keep the session on the host | No sign-in goes into a container |
| QA browser owned by the server behind a proxy | The session itself has no network |
| Board names in Polish in every language | They are read back from GitHub |
| Feature documents in the `sdd` format, English headings | The plugin reads them |
| React Flow (`@xyflow/react`) draws the flow graph: the one exception from "only the design system" | The design system has no graph component. React Flow brings focusable nodes; a place to add a step is a node too, so the keyboard meets it in the order of the flow. The layout, the nodes and the colours stay ours |
