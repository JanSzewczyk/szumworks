# Testing

## Gate

```bash
npm run check
```

Type-check, Biome, knip, `ds:check`, `i18n:check`, tests, build.

## Vitest projects

| Project | Covers | Environment |
| --- | --- | --- |
| `server` | `apps/server`, `packages/*` | Node; engine tests run whole flows with real git |
| `web` | `apps/web` `*.test.ts(x)` | Node |
| `storybook` | Every story and its `.test()` checks | Chromium, English |

```bash
npm run test:unit
```

```bash
npx playwright install chromium
```

```bash
npm run test:storybook
```

Configuration: [vitest.config.ts](../../vitest.config.ts).

## CI

[pr-check.yml](../../.github/workflows/pr-check.yml): build, Storybook build, Biome, type-check, knip, design system, translations, unit tests, story tests, coverage, dependency review, React Doctor. [codeql.yml](../../.github/workflows/codeql.yml): CodeQL. [release.yml](../../.github/workflows/release.yml): a release after a merge to `main` ([releases](../operations/releases.md)).

## Trial runs

Set `SZUMWORKS_HOME` to a temporary folder and use another `SZUMWORKS_PORT`; never touch `~/.szumworks`. Use a separate `SZUMWORKS_BOARD_TITLE` when trying the board.
