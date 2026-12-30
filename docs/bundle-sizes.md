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
| `Spinner` | 9.0 | 8.9 |
| `ThemeProvider`, `Button` | 15.7 | 15.5 |
| `Select` | 35.8 | 34.5 |
| `DatePicker` | 51.7 | 49.3 |
| `Dialog` | 18.8 | 17.7 |
| `LineChart` | 22.7 | 21.0 |
| `DataTable` | 65.9 | 61.5 |
| `ThemeProvider`, `Button`, `DataTable` | 67.0 | 62.7 |
| `LogView` | 29.6 | 27.8 |
| `Composer` | 32.1 | 29.8 |
| `springs` from `@satin-glass/tokens` | 0.3 | 0.3 |
| Everything in `controls` | 41.1 | 39.6 |
| Everything in `data` | 218.2 | 201.6 |
| Everything in `feedback` | 22.3 | 21.9 |
| Everything in `foundation` | 20.3 | 20.1 |
| Everything in `layout` | 51.4 | 48.4 |
| Everything in `navigation` | 54.2 | 51.6 |
| Everything in `overlays` | 59.8 | 56.6 |
| Everything in `selection` | 74.4 | 70.5 |
| Every component | 320.0 | 295.6 |

## Stylesheets

The files as they are published. `styles.min.css` is `styles.css` minified; the others are not minified, since a
bundler minifies them for you. Each `css/` file but `css/foundation.css` comes on top of `css/foundation.css`, and
of the files `css/needs.json` lists for it.

| File | Size |
|---|---:|
| `styles.css` | 151.1 |
| `styles.min.css` | 64.9 |
| `css/foundation.css` | 24.8 |
| `css/controls.css` | 15.9 |
| `css/layout.css` | 11.7 |
| `css/navigation.css` | 15.5 |
| `css/selection.css` | 12.8 |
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
| `css/controls.css` | 20.4 |
| `css/layout.css` | 27.5 |
| `css/navigation.css` | 28.6 |
| `css/selection.css` | 37.8 |
| `css/overlays.css` | 23.3 |
| `css/feedback.css` | 22.2 |
| `css/charts.css` | 24.3 |
| `css/graphs.css` | 31.3 |
| `css/table.css` | 37.4 |
| `css/code.css` | 24.3 |
| `css/conversation.css` | 32.1 |
| `css/data.css` | 57.9 |
