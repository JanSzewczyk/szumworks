# Releases

## One version

The whole app has one version, in the root [package.json](../../package.json). The server, the web app and `shared` start from one clone and are never released apart, so their `package.json` files have no `version`.

The app shows it under its name in the menu and in Settings → Data ([version.ts](../../apps/web/src/lib/version.ts)). It is read when the web app is built; `npm start` always builds.

## How a version is made

Every push to `main` starts [release.yml](../../.github/workflows/release.yml), which runs semantic-release with [release.config.js](../../release.config.js):

1. Reads the commits since the last tag `vX.Y.Z`.
2. Picks the next version. Without a commit that counts it stops here.
3. Writes `package.json`, `package-lock.json` and `CHANGELOG.md` and commits them to `main` as `release: vX.Y.Z [skip ci]`.
4. Creates the tag and the GitHub Release.

| Commit on `main` | 0.1.0 becomes |
| --- | --- |
| `fix`, `perf`, a commit made by `git revert` | 0.1.1 |
| `feat` | 0.2.0 |
| `!` after the type, or a `BREAKING CHANGE:` footer | 1.0.0 |
| Any other type | No release |

- Never change the version or `CHANGELOG.md` by hand.
- Commit headers decide, so merge with rebase or a merge commit. A squash of several commits takes the pull request's title; `Feature: …` is not a type and makes no release.
- After a release, open pull requests need an update of their branch: the ruleset of `main` wants them up to date.

## The deploy key

The ruleset of `main` accepts only pull requests with green checks, and `GITHUB_TOKEN` cannot pass it. The release commit is pushed with a deploy key that the ruleset lets through:

| Where | What |
| --- | --- |
| Settings → Deploy keys | The public key, with write access |
| Settings → Secrets and variables → Actions | The private key, as `RELEASE_DEPLOY_KEY` |
| Settings → Rules → Rulesets → `default-branch` → Bypass list | Deploy keys |

Whoever has the private key can push to `main` without a pull request. The exception covers every deploy key of the repository with write access, so add no other.

## When a release fails

| Problem | Fix |
| --- | --- |
| `Check the deploy key` fails | Add the secret `RELEASE_DEPLOY_KEY` |
| The checkout fails, or the push is refused by a rule | Check the three settings above |
| A commit was merged while the release ran | Nothing; the run of that merge makes the release |

Run the workflow again from the Actions tab: it takes every commit since the last tag.
