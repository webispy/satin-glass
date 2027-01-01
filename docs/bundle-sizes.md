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
| `ThemeProvider`, `Button` | 15.8 | 15.6 |
| `Select` | 35.6 | 34.2 |
| `DatePicker` | 61.4 | 58.3 |
| `Dialog` | 18.5 | 17.5 |
| `LineChart` | 23.5 | 21.9 |
| `DataTable` | 66.6 | 62.1 |
| `ThemeProvider`, `Button`, `DataTable` | 67.9 | 63.3 |
| `LogView` | 29.4 | 27.5 |
| `Composer` | 31.9 | 29.6 |
| `springs` from `@satin-glass/tokens` | 0.3 | 0.3 |
| Everything in `controls` | 42.3 | 40.3 |
| Everything in `data` | 218.6 | 201.8 |
| Everything in `feedback` | 21.8 | 21.5 |
| Everything in `foundation` | 22.7 | 22.5 |
| Everything in `layout` | 50.8 | 48.0 |
| Everything in `navigation` | 53.5 | 50.9 |
| Everything in `overlays` | 59.3 | 56.2 |
| Everything in `selection` | 85.2 | 80.7 |
| Every component | 328.4 | 303.0 |

## Stylesheets

The files as they are published. `styles.min.css` is `styles.css` minified; the others are not minified, since a
bundler minifies them for you. Each `css/` file but `css/foundation.css` comes on top of `css/foundation.css`, and
of the files `css/needs.json` lists for it.

| File | Size |
|---|---:|
| `styles.css` | 159.2 |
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
| `css/table.css` | 15.1 |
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
| `css/data.css` | 61.7 |
