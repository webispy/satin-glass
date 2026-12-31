<p align="center"><img src="assets/brand/satin-glass-256.png" width="96" height="96" alt=""></p>

# Satin Glass

**English** · [한국어](README.ko.md)

[![npm](https://img.shields.io/npm/v/@satin-glass/react?label=npm&color=5b5bd6)](https://www.npmjs.com/package/@satin-glass/react)
[![CI](https://github.com/webispy/satin-glass/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/webispy/satin-glass/actions/workflows/ci.yml)

Satin Glass is a React UI library with a frosted glass look, written in TypeScript. It has buttons, form controls, tables, charts and components for chatting with AI agents.

**Status: alpha.** The design and the API can still change from one minor release to the next, and a single maintainer makes all the changes. [Issues](https://github.com/webispy/satin-glass/issues) are welcome; pull requests are not accepted yet. See [Before you use it in a project](#before-you-use-it-in-a-project) for the requirements and what hasn't been tested yet.

You can try every component in the [gallery](https://webispy.github.io/satin-glass/gallery/?lang=en).

<a href="https://webispy.github.io/satin-glass/gallery/?lang=en">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/readme/preview-dark.jpg">
    <img src="assets/readme/preview.jpg" alt="A music player, living room controls and a tab bar in frosted glass on a violet and pink background">
  </picture>
</a>

**[Open the gallery](https://webispy.github.io/satin-glass/gallery/?lang=en)** · [Getting started](https://webispy.github.io/satin-glass/reference/?lang=en#/guide/start) · [Reference](https://webispy.github.io/satin-glass/reference/?lang=en)

## At a glance

- **Scope:** more than 150 components, counting parts such as `MenuItem` and 14 icons. Besides buttons, form controls and overlays, there are date and time pickers, split views, data tables, charts, and tree, diff and log views. The [reference](https://webispy.github.io/satin-glass/reference/?lang=en) lists them all.
- **Styling:** plain CSS files, with no CSS-in-JS runtime. Colours, spacing and corner radii are CSS variables.
- **Dependencies:** `react`, `core` and `tokens` depend only on one another. React and React DOM are peer dependencies, and `a2ui` also has third-party ones.
- **Right to left:** layouts and controls follow the inherited direction. Code, diff and log views stay left to right.
- **Icons:** bring your own. The library includes only the 14 its components draw themselves.
- **Weight:** a `Button` with its `ThemeProvider` adds about 18 kB of JavaScript, and a `DataTable` on its own under 70 kB, both gzipped and without React. The full stylesheet is about 65 kB, minified and gzipped. [Bundle sizes](docs/bundle-sizes.md) lists more.

## Motion

<table>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcset="assets/readme/wheel.jpg">
        <source media="(prefers-color-scheme: dark)" srcset="assets/readme/wheel-dark.webp">
        <img src="assets/readme/wheel.webp" alt="Flicking the hour and minute wheels of a time picker">
      </picture><br>
      Time wheel
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcset="assets/readme/tab.jpg">
        <source media="(prefers-color-scheme: dark)" srcset="assets/readme/tab-dark.webp">
        <img src="assets/readme/tab.webp" alt="Dragging the selection along a tab bar">
      </picture><br>
      Tab bar
    </td>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcset="assets/readme/controls.jpg">
        <source media="(prefers-color-scheme: dark)" srcset="assets/readme/controls-dark.webp">
        <img src="assets/readme/controls.webp" alt="Using a segmented control, a switch and a slider">
      </picture><br>
      Segmented control, switch and slider
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcset="assets/readme/menu.jpg">
        <source media="(prefers-color-scheme: dark)" srcset="assets/readme/menu-dark.webp">
        <img src="assets/readme/menu.webp" alt="A menu opening from its button and closing">
      </picture><br>
      Menu
    </td>
  </tr>
</table>

## Getting started

```bash
npm i @satin-glass/react
```

```tsx
import '@satin-glass/react/styles.css';
import { ThemeProvider, createTheme, Button } from '@satin-glass/react';

export function App() {
  return (
    <ThemeProvider theme={createTheme({ mode: 'system' })}>
      <Button variant="filled">Continue</Button>
    </ThemeProvider>
  );
}
```

Here the theme follows the system setting. Light and dark themes each have a high-contrast version. Components also respect preferences for reduced motion and reduced transparency, and you can use them with a keyboard.

The components' built-in words come in English (the default) and Korean. The theme's `locale` option chooses the language and the format of dates and numbers: `createTheme({ locale: 'ko-KR' })`. For other languages, supply your own translations through the theme.

[Getting started](https://webispy.github.io/satin-glass/reference/?lang=en#/guide/start) explains how to load Pretendard (the font we recommend), import only the CSS you need, and use CSS layers alongside a utility framework.

## Before you use it in a project

You'll need React 18 (18.2 or later) or 19. The packages are ESM only (no CommonJS build), and a bundler is assumed. Browser support starts at around Chrome and Edge 113, Safari 17.2 and Firefox 121. `@satin-glass/react` also renders on the server.

Satin Glass is in alpha (0.x), so minor releases can change the API. The [changelog](CHANGELOG.md) explains what changed and what to use instead.

To try what is coming next, install `@satin-glass/react@nightly`. It is built from `main` and published automatically once that commit has passed CI (type checks, unit tests, and browser tests in Chromium, Firefox and WebKit) and a nightly run in WebKit on macOS. No person approves it first, and it skips the full test run that a release gets, so use a release in anything that matters. A nightly published by hand needs CI too, but can go out before the macOS run.

We haven't yet tested the library on real mobile devices or with screen readers.

The packages send no usage data and make no requests of their own. Components load the images and media they are given, `useImageTint` loads the image whose colour it reads, and links open the addresses they are given. To use `a2ui`, your app also installs the A2UI packages and zod. The built-in icons are the project's own drawings, and no font is included.

The documentation site's own files all come from its own origin, and it sets no cookies. Its A2UI examples can also load media from other sites, if you turn that on. When you switch the language, the site saves your choice in the browser, where storage is available.

### Supported versions

"Tested in CI" means that automated tests run on that version. "Expected" means that it should work, but no automated test runs on it.

| | Version | How we know |
|---|---|---|
| React | 19 | Tested in CI (19.3): unit tests, browser tests and a Next.js build |
| | 18.3 | Tested in CI: the unit tests of `@satin-glass/react` only, except those that use React 19's own APIs |
| | 18.2 | Expected: type-checking and server rendering tried once by hand |
| | 18.2 and 18.3, for `@satin-glass/a2ui` | Expected, but untested |
| Desktop browsers | The Chromium, Firefox and WebKit of the Playwright version this repository pins | Tested in CI: Chromium on pull requests that affect the browser tests, all three on `main`. These runs leave out the timing checks, and WebKit's failed motion checks are only warnings on Linux; the nightly run on macOS, when `main` has changed, does fail on them |
| | Chrome and Edge from 113, Safari from 17.2, Firefox from 121 | Expected, from the CSS features the styles use |
| Mobile browsers | Safari on iOS from 17.2, Chrome on Android from 113 | Expected: the tests emulate touch in desktop builds rather than on real devices |
| Node, for server rendering | 24 | Tested in CI |
| | 18 or later | Expected: `@satin-glass/react` tried once by hand, with 18, 20 and 22 |
| TypeScript | 5.9 | Tested in CI: the packages and the documentation site are type-checked with it |
| | Other 5.x versions | Expected: `@satin-glass/react` tried once by hand, with 5.0.4, 5.4.5 and 5.8.3 |

Before 1.0, a minor release can raise a minimum version. The changelog then lists it under Breaking changes.

## Packages

For a React app, installing `@satin-glass/react` is enough. `core` and `tokens` are installed with it.

| Package | What it provides |
|---|---|
| [`@satin-glass/react`](packages/react) | React components and hooks |
| [`@satin-glass/core`](packages/core) | Styles and behaviour you can use without React |
| [`@satin-glass/tokens`](packages/tokens) | Design tokens |
| [`@satin-glass/a2ui`](packages/a2ui) (experimental) | A renderer for interfaces that agents describe in A2UI |

## Contributing

[Issues](https://github.com/webispy/satin-glass/issues) are welcome. We're not accepting pull requests while the library is in alpha. Please report security problems [privately](SECURITY.md).

[CONTRIBUTING.md](CONTRIBUTING.md) covers local setup and testing. The design principles are in the [design language](docs/design-language.md), written in Korean with an English summary.

## Licence

[Apache License 2.0](LICENSE). It gives no permission to use the name "Satin Glass", beyond what is customary to say where the work comes from and to reproduce [NOTICE](NOTICE) (section 6). You're welcome to write that a project is built with Satin Glass. We ask that you give a fork or a product a name of its own.

The documentation site includes third-party work, under the licences in its [list](https://webispy.github.io/satin-glass/third-party-licences.txt).
