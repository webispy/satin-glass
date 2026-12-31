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
| `Select` | 35.3 | 34.0 |
| `DatePicker` | 51.2 | 48.8 |
| `Dialog` | 18.3 | 17.4 |
| `LineChart` | 22.3 | 20.9 |
| `DataTable` | 66.5 | 62.0 |
| `ThemeProvider`, `Button`, `DataTable` | 67.7 | 63.2 |
| `LogView` | 29.3 | 27.5 |
| `Composer` | 31.8 | 29.5 |
| `springs` from `@satin-glass/tokens` | 0.3 | 0.3 |
| Everything in `controls` | 42.3 | 40.3 |
| Everything in `data` | 217.2 | 200.4 |
| Everything in `feedback` | 21.8 | 21.5 |
| Everything in `foundation` | 22.5 | 22.3 |
| Everything in `layout` | 50.9 | 48.0 |
| Everything in `navigation` | 53.4 | 50.8 |
| Everything in `overlays` | 58.9 | 55.7 |
| Everything in `selection` | 74.0 | 70.3 |
| Every component | 321.7 | 296.4 |

## Stylesheets

The files as they are published. `styles.min.css` is `styles.css` minified; the others are not minified, since a
bundler minifies them for you. Each `css/` file but `css/foundation.css` comes on top of `css/foundation.css`, and
of the files `css/needs.json` lists for it.

| File | Size |
|---|---:|
| `styles.css` | 155.0 |
| `styles.min.css` | 66.8 |
| `css/foundation.css` | 24.8 |
| `css/controls.css` | 17.1 |
| `css/layout.css` | 11.9 |
| `css/navigation.css` | 15.8 |
| `css/selection.css` | 13.8 |
| `css/overlays.css` | 8.1 |
| `css/feedback.css` | 6.5 |
| `css/charts.css` | 12.2 |
| `css/graphs.css` | 4.6 |
| `css/table.css` | 14.8 |
| `css/code.css` | 10.6 |
| `css/conversation.css` | 27.2 |
| `css/data.css` | 65.0 |

## Stylesheets with what they need

What an app loads when it imports the stylesheets one by one: `css/foundation.css`, the files
[`css/needs.json`](../packages/core/css-needs.json) lists for the stylesheet, and the stylesheet itself (for
`data`, what its five sheets need, combined), joined and minified as a bundler would.

| File | With what it needs |
|---|---:|
| `css/foundation.css` | 14.3 |
| `css/controls.css` | 21.1 |
| `css/layout.css` | 28.3 |
| `css/navigation.css` | 29.5 |
| `css/selection.css` | 39.2 |
| `css/overlays.css` | 24.0 |
| `css/feedback.css` | 22.9 |
| `css/charts.css` | 24.9 |
| `css/graphs.css` | 32.3 |
| `css/table.css` | 38.7 |
| `css/code.css` | 25.1 |
| `css/conversation.css` | 32.9 |
| `css/data.css` | 59.7 |
