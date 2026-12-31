# Bundle sizes

Written by `node scripts/sizes.mjs`; do not edit it by hand. Sizes are in kB (1000 bytes) after gzip, for the code in
this tree. For a release, read this file at the release's tag. The releases from 0.6.0 to 0.11.0 do not have it: their
sizes are in the README at the tag, on the line that starts with "Size" (for example,
[0.11.0](https://github.com/webispy/satin-glass/blob/v0.11.0/README.md)).

## Components

What an import from `@satin-glass/react` (or the package a row names) adds to an app, bundled and minified, without
React. An app that uses several components pays for what they share once, so the rows do not add up.

| Import | esbuild | Vite (Rolldown) |
|---|---:|---:|
| `niceTicks` | 0.5 | 0.5 |
| `Spinner` | 8.9 | 8.9 |
| `ThemeProvider`, `Button` | 15.7 | 15.5 |
| `Select` | 35.8 | 34.4 |
| `DatePicker` | 51.7 | 49.3 |
| `Dialog` | 18.7 | 17.7 |
| `LineChart` | 22.6 | 21.0 |
| `DataTable` | 67.1 | 62.6 |
| `ThemeProvider`, `Button`, `DataTable` | 68.3 | 63.7 |
| `LogView` | 29.8 | 27.9 |
| `Composer` | 32.2 | 29.9 |
| `springs` from `@satin-glass/tokens` | 0.3 | 0.3 |
| Everything in `controls` | 42.7 | 40.7 |
| Everything in `data` | 219.5 | 202.7 |
| Everything in `feedback` | 22.2 | 21.9 |
| Everything in `foundation` | 20.3 | 20.1 |
| Everything in `layout` | 51.4 | 48.4 |
| Everything in `navigation` | 54.2 | 51.6 |
| Everything in `overlays` | 59.7 | 56.6 |
| Everything in `selection` | 74.7 | 70.8 |
| Every component | 322.9 | 297.6 |

## Stylesheets

The files as they are published. `styles.min.css` is `styles.css` minified; the others are not minified, since a
bundler minifies them for you. Each `css/` file but `css/foundation.css` comes on top of `css/foundation.css`, and
of the files `css/needs.json` lists for it.

| File | Size |
|---|---:|
| `styles.css` | 152.5 |
| `styles.min.css` | 65.4 |
| `css/foundation.css` | 24.8 |
| `css/controls.css` | 16.5 |
| `css/layout.css` | 11.7 |
| `css/navigation.css` | 15.5 |
| `css/selection.css` | 13.5 |
| `css/overlays.css` | 7.9 |
| `css/feedback.css` | 6.5 |
| `css/charts.css` | 11.7 |
| `css/graphs.css` | 4.6 |
| `css/table.css` | 14.2 |
| `css/code.css` | 10.6 |
| `css/conversation.css` | 27.1 |
| `css/data.css` | 63.9 |

## Stylesheets with what they need

What an app loads when it imports the stylesheets one by one: `css/foundation.css`, the files
[`css/needs.json`](../packages/core/css-needs.json) lists for the stylesheet, and the stylesheet itself (for
`data`, what its five sheets need, combined), joined and minified as a bundler would.

| File | With what it needs |
|---|---:|
| `css/foundation.css` | 14.0 |
| `css/controls.css` | 20.7 |
| `css/layout.css` | 27.7 |
| `css/navigation.css` | 28.9 |
| `css/selection.css` | 38.3 |
| `css/overlays.css` | 23.5 |
| `css/feedback.css` | 22.4 |
| `css/charts.css` | 24.3 |
| `css/graphs.css` | 31.5 |
| `css/table.css` | 37.8 |
| `css/code.css` | 24.5 |
| `css/conversation.css` | 32.4 |
| `css/data.css` | 58.4 |
