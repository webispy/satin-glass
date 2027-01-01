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
| `Select` | 35.4 | 34.0 |
| `DatePicker` | 57.6 | 54.7 |
| `Dialog` | 18.3 | 17.4 |
| `LineChart` | 22.3 | 20.9 |
| `DataTable` | 66.5 | 62.0 |
| `ThemeProvider`, `Button`, `DataTable` | 67.7 | 63.2 |
| `LogView` | 29.4 | 27.5 |
| `Composer` | 31.9 | 29.5 |
| `springs` from `@satin-glass/tokens` | 0.3 | 0.3 |
| Everything in `controls` | 42.3 | 40.3 |
| Everything in `data` | 217.3 | 200.4 |
| Everything in `feedback` | 21.8 | 21.5 |
| Everything in `foundation` | 22.6 | 22.3 |
| Everything in `layout` | 50.9 | 48.0 |
| Everything in `navigation` | 53.4 | 50.8 |
| Everything in `overlays` | 58.9 | 55.8 |
| Everything in `selection` | 81.0 | 76.7 |
| Every component | 322.8 | 297.5 |

## Stylesheets

The files as they are published. `styles.min.css` is `styles.css` minified; the others are not minified, since a
bundler minifies them for you. Each `css/` file but `css/foundation.css` comes on top of `css/foundation.css`, and
of the files `css/needs.json` lists for it.

| File | Size |
|---|---:|
| `styles.css` | 156.5 |
| `styles.min.css` | 67.5 |
| `css/foundation.css` | 24.9 |
| `css/controls.css` | 17.1 |
| `css/layout.css` | 11.9 |
| `css/navigation.css` | 15.8 |
| `css/selection.css` | 14.6 |
| `css/overlays.css` | 8.1 |
| `css/feedback.css` | 6.5 |
| `css/charts.css` | 12.2 |
| `css/graphs.css` | 4.6 |
| `css/table.css` | 14.8 |
| `css/code.css` | 10.6 |
| `css/conversation.css` | 27.6 |
| `css/data.css` | 65.5 |

## Stylesheets with what they need

What an app loads when it imports the stylesheets one by one: `css/foundation.css`, the files
[`css/needs.json`](../packages/core/css-needs.json) lists for the stylesheet, and the stylesheet itself (for
`data`, what its five sheets need, combined), joined and minified as a bundler would.

| File | With what it needs |
|---|---:|
| `css/foundation.css` | 14.3 |
| `css/controls.css` | 21.2 |
| `css/layout.css` | 28.4 |
| `css/navigation.css` | 29.6 |
| `css/selection.css` | 39.6 |
| `css/overlays.css` | 24.1 |
| `css/feedback.css` | 23.0 |
| `css/charts.css` | 25.0 |
| `css/graphs.css` | 32.4 |
| `css/table.css` | 39.3 |
| `css/code.css` | 25.1 |
| `css/conversation.css` | 33.0 |
| `css/data.css` | 60.3 |
