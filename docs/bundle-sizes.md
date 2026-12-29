# Bundle sizes

Written by `node scripts/sizes.mjs`; do not edit it by hand. Sizes are in kB (1000 bytes) after gzip, for the code in
this tree. For a release, read this file at the release's tag (the README's Size
line up to 0.11.0).

## Components

What an import from `@satin-glass/react` adds to an app, bundled and minified, without React. An app that uses several
components pays for what they share once, so the rows do not add up.

| Import | esbuild | Vite (Rolldown) |
|---|---:|---:|
| `ThemeProvider`, `Button` | 18.0 | 17.6 |
| `Select` | 37.4 | 35.8 |
| `DatePicker` | 52.3 | 49.8 |
| `Dialog` | 27.6 | 26.8 |
| `LineChart` | 24.6 | 23.0 |
| `DataTable` | 67.8 | 63.2 |
| `ThemeProvider`, `Button`, `DataTable` | 68.8 | 64.2 |
| `LogView` | 31.6 | 29.6 |
| `Composer` | 33.9 | 31.4 |
| Everything in `controls` | 41.1 | 39.5 |
| Everything in `data` | 219.8 | 203.2 |
| Everything in `feedback` | 24.0 | 23.5 |
| Everything in `foundation` | 22.6 | 22.2 |
| Everything in `layout` | 52.8 | 49.7 |
| Everything in `navigation` | 54.7 | 52.1 |
| Everything in `overlays` | 60.9 | 57.5 |
| Everything in `selection` | 74.7 | 70.7 |
| Every component | 317.9 | 293.4 |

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
