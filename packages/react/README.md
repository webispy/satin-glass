# @satin-glass/react

React components for [Satin Glass](https://github.com/webispy/satin-glass): frosted, grained translucency, a fixed top light and a soft sheen, with motion that stretches and sticks. Controls, layout, navigation, selection, overlays, feedback, and data (a virtualised table and SVG charts).

```bash
npm i @satin-glass/react
```

The tokens and the behaviour core come with it as dependencies. React 18 (18.2 or later) or 19.

The package is ESM only (no CommonJS build), and a bundler is assumed. Rendering on a server needs Node 18 or later.

**Status: alpha.** Minor releases can change the API; the [changelog](https://github.com/webispy/satin-glass/blob/main/CHANGELOG.md) explains what changed and what to use instead. Browser support starts at around Chrome and Edge 113, Safari 17.2 and Firefox 121; [Supported versions](https://github.com/webispy/satin-glass/blob/main/README.md#supported-versions) says which versions are tested. The library has not yet been tested on real mobile devices or with screen readers.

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

Components are also exported by category (`@satin-glass/react/controls`, `/data`, …) with matching stylesheets (`@satin-glass/react/css/<category>.css`, `foundation.css` first). `styles.layer.css` puts everything in `@layer satin-glass`; `styles.min.css` is `styles.css` minified, for a `<link>` without a bundler. Each stylesheet has a TypeScript declaration that exports nothing, so the import type-checks with no bundler's ambient types; an app whose loader gives the import a value (a `CSSStyleSheet`, class names) declares that module itself: `declare module '@satin-glass/react/styles.css' { … }`.

See the [docs](https://webispy.github.io/satin-glass/) for every component, and [Getting started](https://webispy.github.io/satin-glass/reference/#/guide/start) for the category table and which stylesheets each category needs.

Licensed under [Apache-2.0](https://github.com/webispy/satin-glass/blob/main/LICENSE).
