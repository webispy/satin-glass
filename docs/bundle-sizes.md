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
| `Select` | 37.2 | 35.6 |
| `DatePicker` | 52.2 | 49.8 |
| `Dialog` | 27.5 | 26.7 |
| `LineChart` | 24.5 | 22.9 |
| `DataTable` | 67.7 | 63.1 |
| `ThemeProvider`, `Button`, `DataTable` | 68.7 | 64.1 |
| `LogView` | 31.5 | 29.5 |
| `Composer` | 33.4 | 31.0 |
| Everything in `controls` | 40.9 | 39.3 |
| Everything in `data` | 218.2 | 201.6 |
| Everything in `feedback` | 23.9 | 23.4 |
| Everything in `foundation` | 22.5 | 22.1 |
| Everything in `layout` | 52.7 | 49.6 |
| Everything in `navigation` | 54.3 | 51.7 |
| Everything in `overlays` | 58.6 | 55.4 |
| Everything in `selection` | 74.5 | 70.6 |
| Every component | 313.6 | 289.4 |

## Stylesheets

The files as they are published. `styles.min.css` is `styles.css` minified; the others are not minified, which a
bundler does for you. A category file comes on top of `css/foundation.css`.

| File | Size |
|---|---:|
| `styles.css` | 148.7 |
| `styles.min.css` | 64.3 |
| `css/controls.css` | 15.8 |
| `css/data.css` | 63.8 |
| `css/feedback.css` | 6.5 |
| `css/foundation.css` | 24.1 |
| `css/layout.css` | 11.7 |
| `css/navigation.css` | 15.4 |
| `css/overlays.css` | 6.8 |
| `css/selection.css` | 12.8 |
