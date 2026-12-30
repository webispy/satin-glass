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
| `ThemeProvider`, `Button` | 15.6 | 15.4 |
| `Select` | 35.7 | 34.3 |
| `DatePicker` | 51.3 | 48.9 |
| `Dialog` | 18.8 | 17.7 |
| `LineChart` | 22.7 | 21.0 |
| `DataTable` | 66.4 | 62.0 |
| `ThemeProvider`, `Button`, `DataTable` | 67.5 | 63.1 |
| `LogView` | 29.4 | 27.7 |
| `Composer` | 31.9 | 29.7 |
| `springs` from `@satin-glass/tokens` | 0.3 | 0.3 |
| Everything in `controls` | 39.7 | 38.4 |
| Everything in `data` | 218.8 | 202.2 |
| Everything in `feedback` | 22.1 | 21.8 |
| Everything in `foundation` | 20.1 | 20.0 |
| Everything in `layout` | 51.3 | 48.3 |
| Everything in `navigation` | 53.8 | 51.3 |
| Everything in `overlays` | 59.7 | 56.5 |
| Everything in `selection` | 73.8 | 69.9 |
| Every component | 318.3 | 294.0 |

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
