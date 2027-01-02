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
| `Spinner` | 9.0 | 9.0 |
| `ThemeProvider`, `Button` | 15.9 | 15.7 |
| `Select` | 35.8 | 34.3 |
| `DatePicker` | 61.5 | 58.4 |
| `Dialog` | 18.5 | 17.5 |
| `LineChart` | 23.6 | 22.1 |
| `DataTable` | 68.2 | 63.6 |
| `ThemeProvider`, `Button`, `DataTable` | 69.5 | 64.8 |
| `LogView` | 29.5 | 27.6 |
| `Composer` | 32.1 | 29.7 |
| `springs` from `@satin-glass/tokens` | 0.3 | 0.3 |
| Everything in `controls` | 43.7 | 41.6 |
| Everything in `data` | 220.3 | 203.4 |
| Everything in `feedback` | 21.9 | 21.6 |
| Everything in `foundation` | 22.8 | 22.6 |
| Everything in `layout` | 50.9 | 48.1 |
| Everything in `navigation` | 53.6 | 51.0 |
| Everything in `overlays` | 59.4 | 56.4 |
| Everything in `selection` | 85.3 | 80.8 |
| Every component | 329.9 | 304.4 |

## Stylesheets

The files as they are published. `styles.min.css` is `styles.css` minified; the others are not minified, since a
bundler minifies them for you. Each `css/` file but `css/foundation.css` comes on top of `css/foundation.css`, and
of the files `css/needs.json` lists for it.

| File | Size |
|---|---:|
| `styles.css` | 159.3 |
| `styles.min.css` | 68.9 |
| `css/foundation.css` | 25.0 |
| `css/controls.css` | 17.3 |
| `css/layout.css` | 12.3 |
| `css/navigation.css` | 15.8 |
| `css/selection.css` | 15.1 |
| `css/overlays.css` | 8.3 |
| `css/feedback.css` | 6.5 |
| `css/charts.css` | 12.7 |
| `css/graphs.css` | 4.6 |
| `css/table.css` | 15.2 |
| `css/code.css` | 10.8 |
| `css/conversation.css` | 27.8 |
| `css/data.css` | 66.7 |

## Stylesheets with what they need

What an app loads when it imports the stylesheets one by one: `css/foundation.css`, the files
[`css/needs.json`](../packages/core/css-needs.json) lists for the stylesheet, and the stylesheet itself (for
`data`, what its five sheets need, combined), joined and minified as a bundler would.

| File | With what it needs |
|---|---:|
| `css/foundation.css` | 14.4 |
| `css/controls.css` | 21.4 |
| `css/layout.css` | 28.9 |
| `css/navigation.css` | 29.8 |
| `css/selection.css` | 40.5 |
| `css/overlays.css` | 24.3 |
| `css/feedback.css` | 23.2 |
| `css/charts.css` | 25.7 |
| `css/graphs.css` | 33.0 |
| `css/table.css` | 40.3 |
| `css/code.css` | 25.5 |
| `css/conversation.css` | 33.4 |
| `css/data.css` | 61.8 |
