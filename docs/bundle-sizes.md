# Bundle sizes

Written by `node scripts/sizes.mjs`; do not edit it by hand. Sizes are in kB (1000 bytes) after gzip, for the code in
this tree. For a release, read this file at the release's tag (the README's Size
line up to 0.11.0).

## Components

What an import from `@satin-glass/react` adds to an app, bundled and minified, without React. An app that uses several
components pays for what they share once, so the rows do not add up.

| Import | esbuild | Vite (Rolldown) |
|---|---:|---:|
| `ThemeProvider`, `Button` | 17.9 | 17.6 |
| `Select` | 36.9 | 35.3 |
| `DatePicker` | 51.9 | 49.5 |
| `Dialog` | 27.2 | 26.4 |
| `LineChart` | 24.5 | 22.9 |
| `DataTable` | 67.4 | 62.9 |
| `ThemeProvider`, `Button`, `DataTable` | 68.4 | 63.9 |
| `LogView` | 31.5 | 29.5 |
| `Composer` | 33.4 | 31.0 |
| Everything in `controls` | 40.9 | 39.3 |
| Everything in `data` | 217.5 | 201.0 |
| Everything in `feedback` | 23.9 | 23.4 |
| Everything in `foundation` | 22.2 | 21.9 |
| Everything in `layout` | 52.4 | 49.3 |
| Everything in `navigation` | 54.0 | 51.4 |
| Everything in `overlays` | 58.3 | 55.1 |
| Everything in `selection` | 74.2 | 70.3 |
| Every component | 312.9 | 288.9 |

## Stylesheets

The files as they are published. `styles.min.css` is `styles.css` minified; the others are not minified, which a
bundler does for you. A category file comes on top of `css/foundation.css`.

| File | Size |
|---|---:|
| `styles.css` | 148.6 |
| `styles.min.css` | 64.2 |
| `css/controls.css` | 15.8 |
| `css/data.css` | 63.7 |
| `css/feedback.css` | 6.5 |
| `css/foundation.css` | 24.1 |
| `css/layout.css` | 11.7 |
| `css/navigation.css` | 15.4 |
| `css/overlays.css` | 6.8 |
| `css/selection.css` | 12.8 |
