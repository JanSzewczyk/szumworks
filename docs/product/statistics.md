# Statistics

Only runs that ended or wait for the user are counted. Every number opens its runs; every percentage shows "out of how many". Periods: 30, 90, 365 days or all. Costs are the SDK's estimate, for comparison only.

| View | Question |
| --- | --- |
| Fixes | Which member and model needs the most rounds and gets the most remarks |
| Cost | What one approved change costs and takes per flow, failed runs included |
| Stops | At which step and why work stops |
| Configuration | Results right before and after each team change |
| Reviewer | How often the user rejected what the reviewer let through |
| Your time | Waiting and review time, share approved without fixes |
| Quality | Bugs, reverts and red CI after merges, per project and class |

## Definitions

- **Approved:** approved by the user and merged.
- **Without fixes:** also never sent back, no failed verdict in the last judged round, and merged exactly as published.
- Slices count under their feature.
- Server approvals (level 2) say nothing about the user and are left out of the user's measures.

Each measure is defined once, in [measures.ts](../../apps/server/src/statistics/measures.ts).

## Outcomes after merge

For 30 days the server reads CI of the merge commit and looks for a revert. A bug found later is marked by the user on the run; the user's mark overrides what was found.

A member's page shows results per version and recurring remarks (grouped by shared words, no model).
