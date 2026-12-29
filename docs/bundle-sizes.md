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
| `ThemeProvider`, `Button` | 18.2 | 17.8 |
| `Select` | 38.5 | 36.8 |
| `DatePicker` | 53.9 | 51.4 |
| `Dialog` | 28.3 | 27.5 |
| `LineChart` | 25.4 | 23.6 |
| `DataTable` | 69.2 | 64.5 |
| `ThemeProvider`, `Button`, `DataTable` | 70.2 | 65.5 |
| `LogView` | 32.2 | 30.2 |
| `Composer` | 34.7 | 32.2 |
| Everything in `controls` | 42.5 | 40.9 |
| Everything in `data` | 221.5 | 204.7 |
| Everything in `feedback` | 24.9 | 24.3 |
| Everything in `foundation` | 22.8 | 22.4 |
| Everything in `layout` | 54.1 | 50.7 |
| Everything in `navigation` | 56.4 | 53.6 |
| Everything in `overlays` | 62.2 | 58.6 |
| Everything in `selection` | 76.6 | 72.5 |
| Every component | 320.5 | 296.0 |

## Stylesheets

The files as they are published. `styles.min.css` is `styles.css` minified; the others are not minified, which a
bundler does for you. A category file comes on top of `css/foundation.css`.

| File | Size |
|---|---:|
| `styles.css` | 150.3 |
| `styles.min.css` | 65.0 |
| `css/controls.css` | 15.8 |
| `css/data.css` | 64.1 |
| `css/feedback.css` | 6.5 |
| `css/foundation.css` | 24.1 |
| `css/layout.css` | 11.7 |
| `css/navigation.css` | 15.5 |
| `css/overlays.css` | 8.0 |
| `css/selection.css` | 12.8 |
