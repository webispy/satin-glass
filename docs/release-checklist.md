# Release checklist

Copy this list into the release pull request's description and tick each line as it is done. Each step is explained
in [CONTRIBUTING, Releases](https://github.com/webispy/satin-glass/blob/main/CONTRIBUTING.md#releases).
Replace `X.Y.Z` with the version.

## Before the release commit

- [ ] Give every pull request merged and issue closed since the last tag the `X.Y.Z` milestone
- [ ] Run the full `pnpm e2e` on the code to be released and check that it passes; note the number of suites, the
      time it took and every suite that passed only on its second run
- [ ] Run `pnpm perf` on the reference machine (an M1 MacBook Air), and file an issue for each case that fails
- [ ] Run `pnpm soak` there too, and file an issue for each case that leaves something behind

## The release commit, `release: X.Y.Z`

- [ ] Set the version to `X.Y.Z` in every `packages/*/package.json`
- [ ] Add the section `## X.Y.Z — YYYY-MM-DD` to `CHANGELOG.md`, dated in UTC on the day of the release commit:
      `Breaking changes` first, each with its package or packages in front (`[react]`), what to do instead and,
      where an API changed shape, the code before and after; then `Added`, `Changed` and `Fixed`
- [ ] Regenerate the sizes with `pnpm build && node scripts/sizes.mjs` (`scripts/sizes.json`, `docs/bundle-sizes.md`)
- [ ] Add a row to `tests/e2e/FLAKES.md` for each suite that passed only on its second run in the full run
- [ ] Add the release's row to both tables of `docs/release-figures.md`
- [ ] Run `pnpm typecheck`, `pnpm test` and `node scripts/docs-props.mjs --check` before pushing it

## The pull request's description

- [ ] Summarise what is in the release: the number of commits since the last tag, and anything an app has to change
- [ ] Record the checks: the full run, CI on `main`, and the checks on the release commit
- [ ] Paste the summary of `pnpm perf` and the result of `pnpm soak`
- [ ] List the sizes against the last release, with the reason for each one that grew

## After the merge

- [ ] Check that CI on `main`'s head passed, that its subject is still `release: X.Y.Z`, and that the Nightly
      WebKit run on macOS has not failed on it
- [ ] Run the Publish release workflow on `main` with `X.Y.Z`, and approve the `npm-release` environment
- [ ] Check that npm's `latest` is `X.Y.Z` for all four packages
- [ ] Check that the tag `vX.Y.Z` and the GitHub release `X.Y.Z` exist
- [ ] Close the `X.Y.Z` milestone

If the release turns out to be bad, see
[CONTRIBUTING, A bad release](https://github.com/webispy/satin-glass/blob/main/CONTRIBUTING.md#a-bad-release).
