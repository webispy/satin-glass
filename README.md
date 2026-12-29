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

English and Korean are built in. For other languages, supply your own translations through the theme.

[Getting started](https://webispy.github.io/satin-glass/reference/?lang=en#/guide/start) explains how to load Pretendard (the font we recommend), import only the CSS you need, and use CSS layers alongside a utility framework.

## Before you use it in a project

You'll need React 18 (18.2 or later) or 19. The packages are ESM only (no CommonJS build), and a bundler is assumed. Browser support starts at around Chrome and Edge 113, Safari 17.2 and Firefox 121. `@satin-glass/react` also renders on the server.

Satin Glass is in alpha (0.x), so minor releases can change the API. The [changelog](CHANGELOG.md) explains what changed and what to use instead.

We haven't yet tested the library on real mobile devices or with screen readers.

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

[Apache License 2.0](LICENSE)
