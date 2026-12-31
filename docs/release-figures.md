# Figures by release

One row per release in each table, so that trends show: whether the browser tests pass the first time, whether
interaction has become slower, and how the packages grow. The rows are added in the release commit, from the numbers
collected for the release pull request ([release checklist](release-checklist.md)). No performance figure holds back a
release; whether one should will be decided again before the beta. "–" means that there is no figure.

## Tests and performance

- **Suites** and **On the second run:** how many suites the full `pnpm e2e` ran, and how many passed only on their second run.
- **Failures under watch:** rows of [`FLAKES.md`](../tests/e2e/FLAKES.md) not closed at the release's tag.
- **`pnpm perf`:** cases over their limit, on an M1 MacBook Air with the CPU slowed 4×.
- **`pnpm soak`:** cases whose heap, nodes or listeners grew past their limit. There was no such command before 0.12.0.

| Release | Date | Suites | On the second run | Failures under watch | `pnpm perf` | `pnpm soak` |
|---|---|---:|---:|---:|---|---|
| [0.8.0](https://github.com/webispy/satin-glass/pull/293) | 2026-12-06 | 176 | 2 | 55 | part of the full run then | – |
| [0.9.0](https://github.com/webispy/satin-glass/pull/426) | 2026-12-10 | 197 | 6 | 46 | part of the full run then; 2 timing suites passed on their second run | – |
| [0.10.0](https://github.com/webispy/satin-glass/pull/572) | 2026-12-16 | – | 5, and 1 failed twice ([#570](https://github.com/webispy/satin-glass/issues/570)) | 49 | none; 2 of 61 went over in one try of three | – |
| [0.11.0](https://github.com/webispy/satin-glass/pull/719) | 2026-12-27 | 253 | 4 | 38 | 2, 1 and 0 in three runs ([#717](https://github.com/webispy/satin-glass/issues/717)) | – |

## Sizes

Sizes are in kB after gzip, without React, as each release's README reports them (bundled and minified with esbuild).
[Bundle sizes](bundle-sizes.md) lists more, for the code in this tree.

| Release | `ThemeProvider`, `Button` | `DataTable` | Everything | `styles.min.css` |
|---|---:|---:|---:|---:|
| 0.8.0 | 11 | 17.5 | 138 | – |
| 0.9.0 | 12 | 22 | 176 | 45 |
| 0.10.0 | 15 | 26 | 218 | 51 |
| 0.11.0 | 17 | 61 | 282 | 61 |
