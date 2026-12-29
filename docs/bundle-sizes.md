# Bundle sizes

Written by `node scripts/sizes.mjs`; do not edit it by hand. Sizes are in kB (1000 bytes) after gzip, for the code in
this tree. For a release, read this file at the release's tag. The releases from 0.6.0 to 0.11.0 do not have it: their
sizes are in the README at the tag, on the line that starts with "Size" (for example,
[0.11.0](https://github.com/webispy/satin-glass/blob/v0.11.0/README.md)).

## Components

What an import from `@satin-glass/react` adds to an app, bundled and minified, without React. An app that uses several
components pays for what they share once, so the rows do not add up.

| Import | esbuild | Vite (Rolldown) |
|---|---:|---:|
| `ThemeProvider`, `Button` | 18.0 | 17.6 |
| `Select` | 37.9 | 36.2 |
| `DatePicker` | 52.7 | 50.2 |
| `Dialog` | 27.6 | 26.8 |
| `LineChart` | 25.0 | 23.3 |
| `DataTable` | 68.6 | 64.0 |
| `ThemeProvider`, `Button`, `DataTable` | 69.6 | 65.0 |
| `LogView` | 32.1 | 30.0 |
| `Composer` | 34.3 | 31.9 |
| Everything in `controls` | 41.7 | 40.0 |
| Everything in `data` | 220.7 | 203.9 |
| Everything in `feedback` | 24.5 | 23.9 |
| Everything in `foundation` | 22.6 | 22.2 |
| Everything in `layout` | 53.2 | 50.1 |
| Everything in `navigation` | 55.2 | 52.5 |
| Everything in `overlays` | 61.3 | 57.9 |
| Everything in `selection` | 75.4 | 71.4 |
| Every component | 319.1 | 294.6 |

## Stylesheets

The files as they are published. `styles.min.css` is `styles.css` minified; the others are not minified, which a
bundler does for you. A category file comes on top of `css/foundation.css`.

| File | Size |
|---|---:|
| `styles.css` | 150.2 |
| `styles.min.css` | 64.9 |
| `css/controls.css` | 15.8 |
| `css/data.css` | 64.1 |
| `css/feedback.css` | 6.5 |
| `css/foundation.css` | 24.1 |
| `css/layout.css` | 11.7 |
| `css/navigation.css` | 15.4 |
| `css/overlays.css` | 8.0 |
| `css/selection.css` | 12.8 |
