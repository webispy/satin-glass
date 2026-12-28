<p align="center"><img src="assets/brand/satin-glass-256.png" width="128" height="128" alt="Satin Glass"></p>

# Satin Glass

**English** · [한국어](README.ko.md) · [Docs](https://webispy.github.io/satin-glass/)

[![npm](https://img.shields.io/npm/v/@satin-glass/react?label=npm&color=5b5bd6)](https://www.npmjs.com/package/@satin-glass/react)
[![CI](https://github.com/webispy/satin-glass/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/webispy/satin-glass/actions/workflows/ci.yml)
[![Docs](https://github.com/webispy/satin-glass/actions/workflows/pages.yml/badge.svg?branch=main)](https://webispy.github.io/satin-glass/)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

A React UI library built on a glass material that follows the light: frosted, grained translucency, a fixed top light and a soft sheen under the pointer, with motion that stretches and sticks. It is a pnpm monorepo of design tokens, a framework-free behaviour core, React components, and a docs and catalogue app.

> Status: **0.11.0**. Changes are in [`CHANGELOG.md`](CHANGELOG.md).

## Packages

| Path | Package | What it holds |
|---|---|---|
| `packages/tokens` | `@satin-glass/tokens` | OKLCH palette, four themes (light, dark and two high-contrast), spacing, radius, type and motion tokens, built into `tokens.css` and TS values. The build checks WCAG contrast |
| `packages/core` | `@satin-glass/core` | Framework-free behaviour (springs, the pointer sheen, the stretch-and-stick selection, overlay placement, bloom, focus and layer stacks, drag and long press) and the component CSS (`styles.css`, per-category `css/*.css`, `styles.layer.css`, `styles.min.css`) |
| `packages/react` | `@satin-glass/react` | React components and hooks, with per-category entry points (`/controls`, `/data` …) and the core's CSS |
| `packages/a2ui` | `@satin-glass/a2ui` (experimental) | Renders A2UI agent surfaces (protocol v1.0 and v0.9.1, the basic catalog) with Satin Glass components; the A2UI page in the docs is built on it |
| `apps/docs` | — | Docs site (Vite): an introduction, a gallery of live demos with theme switching, and a reference of every component's options and spec |
| `tests/e2e` | — | Playwright: interactions (Chromium, WebKit, Firefox), performance (CPU slowed 4×), screenshots |

## Usage

A React app installs `@satin-glass/react` only; the tokens and the core come with it.

```bash
npm i @satin-glass/react
```

```tsx
import '@satin-glass/react/styles.css';                 // every style in one file
import { ThemeProvider, createTheme, Button } from '@satin-glass/react';

<ThemeProvider theme={createTheme({ mode: 'system' })}>
  <Button variant="filled">Continue</Button>
</ThemeProvider>
```

The language is `en-US` unless the theme sets one: `createTheme({ locale: 'ko-KR' })` sets it once for dates, times, numbers, table sorting and the words components write themselves. Formats follow any locale; built-in words come in English and Korean (other languages get English). For another language, give the theme your words in `messages`, any part of the table, word by word (the type `MessagesOverride` lists every key). A word left out (or a blank string) comes from the nearest outer `ThemeProvider` of the same language and script, else from the built-in words; a function that returns a blank word gives the built-in word instead. A component's own `labels` still win, and built-in English left under another language is marked as English (`lang`) for screen readers. For example:

```tsx
const theme = createTheme({ locale: 'ja-JP', messages: { cancel: 'キャンセル', time: { hour: '時', minute: '分', done: '完了' } } });
```

In React Server Components (the Next.js App Router, for example), the components are client components: a server component can render them and pass them data, but not functions. The plain functions, such as `createTheme`, `tableToCSV`, `niceTicks` and `pageWindow`, are not client-only, so a server component can import and call them from the root or from a category path. A theme whose `messages` hold only strings can be made in a server component too; words that are functions (``date: { days: (n) => `${n}日` }``) cannot be passed from a server component, so make such a theme in a client module (a file with `'use client'` that renders the `ThemeProvider`).

### By category

Components and styles are split into categories with the same names. Import everything from the root (`@satin-glass/react`) or from a category path. Bundlers drop unused JS either way, so the result is the same size; the category paths make it easy to pair components with the stylesheets they need.

```tsx
import '@satin-glass/react/css/foundation.css';         // always first (includes the tokens)
import '@satin-glass/react/css/controls.css';
import '@satin-glass/react/css/data.css';
import '@satin-glass/react/css/selection.css';          // needed by data
import '@satin-glass/react/css/overlays.css';           // needed by data, selection and layout
import '@satin-glass/react/css/layout.css';             // needed by data

import { ThemeProvider } from '@satin-glass/react/foundation';
import { Button } from '@satin-glass/react/controls';
import { DataTable, LineChart } from '@satin-glass/react/data';
```

| Category | Components | CSS to load as well (besides foundation) |
|---|---|---|
| `foundation` | `ThemeProvider` `createTheme` `useTheme` `useLocale` `useMotion` `MotionScope` `Glass` `Text` `Link` `Code` `Prose` `Stack` `Grid` `GridItem` `Container` `Divider` `Portal` `VisuallyHidden`, icons, `useControllable` `useImageTint` `useGlassLight` | — (`overlays` for `Portal`) |
| `controls` | `Button` `IconButton` `ButtonGroup` `Switch` `Slider` `Stepper` `SegmentedControl` `TextField` `NumberField` `SearchField` `FilterBar` `Chip` `ChipGroup` `Badge` `BadgeAnchor` `StatusDot` `Avatar` `AvatarGroup` `Progress` `Spinner` `PageControl` | — |
| `layout` | `Card` `CardMedia` `CardBody` `CardHeader` `List` `ListItem` `ListSection` `Accordion` `Skeleton` `MediaViewer` `SplitView` `useSplitView` `ScrollArea` `Timeline` `TimelineItem` | `controls` `overlays` |
| `navigation` | `TabBar` `Tab` `TabBarAction` `Tabs` `AppBar` `ScrollFade` `Sidebar` `SidebarSection` `SidebarItem` `StatusBar` `StatusItem` `StatusButton` `Breadcrumbs` `NavigationStack` `NavigationPage` `useNavigation` `Pagination` `pageWindow` | `controls` `overlays` |
| `selection` | `Checkbox` `RadioGroup` `Radio` `ChoiceList` `Select` `Combobox` `Calendar` `DatePicker` `RangeCalendar` `DateRangePicker` `Wheel` `WheelGroup` `TimePicker` `TimeWheel` `DateTimePicker` `WeekdayPicker` `describeWeekdays` `toISODate` `toTimeString` `toDateTimeString` | `controls` `overlays` `layout` `navigation` |
| `overlays` | `Dialog` `Sheet` `Drawer` `Menu` `MenuItem` `MenuRadioGroup` `MenuSeparator` `MenuLabel` `Popover` `HoverCard` `ActionSheet` `ContextMenu` `Toaster` `useToast` `Tooltip` | `controls` |
| `feedback` | `Banner` `EmptyState` `Tag` `Thinking` `StreamingCaret` `StreamStatus` | `controls` |
| `data` | `DataTable` `ColumnChooser` `tableToCSV` `LineChart` `BarChart` `DonutChart` `ScatterChart` `SpanChart` `TransitionGraph` `SequenceChart` `RibbonChart` `RibbonHeader` `RibbonRow` `Heatmap` `CalendarHeatmap` `Sparkline` `BarMeter` `IntervalPlot` `Stat` `KeyValueList` `CodeBlock` `DiffView` `diffLines` `LogView` `TreeView` `ToolCall` `TaskList` `TaskItem` `ApprovalRequest` `QuestionRequest` `Message` `MessageCopyButton` `VariantPager` `Citation` `SourceList` `MessageList` `AttachmentCard` `Composer` `ComposerSuggestions` `ComposerDock` `Meter` `meterTone` `niceTicks` `summarizeToolCallStatuses` | `controls` `selection` `overlays` `layout` |

- Only `foundation.css` has to come first; the other category files can load in any order. The `css-split` e2e suite checks, on every docs page, that loading them in reverse, or loading only the files a category needs per the table above, gives the same computed styles as the single file.
- **CSS layers**: if your app orders its own layers (a utility CSS framework, for example), use `@satin-glass/react/styles.layer.css`. Everything sits in `@layer satin-glass`, so unlayered app styles win regardless of specificity. The exceptions are the few declarations marked `!important` (such as a hidden tab panel, visually hidden text, a row while it moves, a theme switch's single frame, forced colours, the 24 px avatar in a `Message`): inside a layer they also win over an app's unlayered `!important` declarations, so unlayered app styles cannot change them; an `!important` declaration in an app layer ordered before `satin-glass` still can. `packages/core/test/css-allowlist.json` lists each with its reason. Put a category file in the layer yourself: `@import '@satin-glass/react/css/controls.css' layer(satin-glass);`.
- **Without a bundler**: for a `<link>` tag or a CDN, use `@satin-glass/react/styles.min.css`. It is `styles.css` minified, under half its size once both are gzipped, with a source map back to it. A bundler minifies `styles.css` for you.
- **Without React**: use `@satin-glass/tokens/tokens.css` (CSS variables) and `@satin-glass/core` (springs, the pointer sheen, the stretch-and-stick selection, overlay placement). The same CSS is in `@satin-glass/core/styles.css` and `@satin-glass/core/css/*`.
- The packages are versioned together.

Pretendard is the recommended font. It is not bundled; load it from a CDN or host it yourself, as the docs app does by bundling the `pretendard` package.

## Compatibility

- **React** 18.2 or later, with React DOM (peer dependencies). The docs app and the tests run on React 19.
- **Browsers**: current Chrome, Edge, Safari and Firefox. The styles rely on `linear()` easing, `color-mix()`, `:has()` and container queries, so the floor is about Chrome and Edge 113, Safari 17.2 and Firefox 121. Where `backdrop-filter` is missing, glass falls back to an opaque fill.
- **Scrollbars that take room** (a mouse on Windows, macOS set to always show them): a modal locks the page's scroll, which on most pages hides the page's scrollbar and gives its width back to the page. The page's content is held still for you. What you fix to the window (`position: fixed`) and place or size from its right edge is not: a bar that spans the window, a centred box, a button at the right. Add `--sg-scroll-lock-gap` to its right inset, `right: var(--sg-scroll-lock-gap, 0px)` for a bar that spans the window, `right: calc(20px + var(--sg-scroll-lock-gap, 0px))` for a button 20 px from the edge, or it shifts each time a modal opens and closes. The library writes that length on the root element while it has hidden the scrollbar (0 otherwise, also on a page whose scrollbar or its room stays while locked); read it, do not set it.
- **Server rendering**: tested: for a page of representative components from each entry point (`@satin-glass/react/foundation`, `/controls` …), `renderToString` writes the same HTML every time, and the page hydrates in jsdom without a mismatch. Give each separately rendered root (several islands on one page, for example) its own `identifierPrefix`, passed to both `renderToString` and `hydrateRoot`: generated ids come from React's `useId`, so two roots without distinct prefixes produce the same ids. Settings that follow the system (`mode: 'system'` and the like) render with the server's defaults (light, standard contrast) and switch to the browser's settings once the page has hydrated; pass the user's choice, from a cookie for example, to avoid that switch. Reduced motion and reduced transparency are the exception: the CSS follows the browser's own setting from the start (reduced transparency where the browser reports it: Chrome and Edge 118 and later; not yet Safari, and Firefox only behind a preference). Build the dates you pass to the date components as local dates on each side, for example `new Date(2026, 11, 1, 12)` from the parts of a `yyyy-mm-dd` string, not `new Date('2026-12-01')`, which JavaScript reads as midnight UTC: an instant falls on different days in different time zones, so the server and the browser would show different days.
- **Shadow DOM**: a tree can be rendered inside an open shadow root in the same document, as a web component does. Load the stylesheet in both places, inside the shadow root and in the document: menus, dialogs, sheets, popovers, pickers' panels and toasts open in the document's `<body>`, and the shadow root inherits the tokens from the document. Wrap the tree in its own `ThemeProvider` inside the shadow root: overlays carry its theme, language and `theme.tokens`, but not CSS variables the page sets on elements around the host. Across the shadow root, arrow keys move focus within a component, Tab stays in a dialog and visits the controls of a custom element inside it, focus returns to the control that opened an overlay if that control can still take focus, and a press outside an anchored panel, such as a menu, closes it; inside the shadow root, a form's submit and reset still reach its fields. An id an app gives an overlay to refer to (`aria-labelledby`, `aria-describedby`) must be in the overlay's own tree, the document, and a field and its form must be in the same tree. Not yet supported: inside a shadow root, `Select`, `Combobox`, `Tooltip`, `HoverCard` (and `Citation`, which opens one) and `ComposerSuggestions`, whose ARIA attributes refer by id between the control and its panel, which a screen reader cannot follow across the shadow root; closed shadow roots; and rendering into an `<iframe>` from the parent page. The lab page's "Inside a shadow root" demo and `tests/e2e/spec/shadow-root.spec.mjs` show it working.
- **Size** (0.11.0, bundled and minified with esbuild, then gzipped; React excluded): `ThemeProvider` and `Button` 17 kB, `DataTable` 61 kB on its own (45 kB on top of those two), everything 282 kB. `styles.css` is 142 kB gzipped, and its minified copy `styles.min.css` 61 kB; a category file is 6–58 kB on top of `foundation.css` (24 kB).
- **Versions**: before 1.0, a minor release (0.x) can change or remove APIs. Each change is listed in [`CHANGELOG.md`](CHANGELOG.md) under Changed or Breaking changes, with what to use instead. Patch releases only fix bugs.

## Development

```bash
pnpm install
pnpm build          # tokens → core → react
pnpm dev            # docs app (http://localhost:5173)
pnpm test           # unit tests (Vitest)
pnpm e2e            # build, then the full check: render matrix, interactions, reduced motion, edge cases, axe (3 engines; matrix and axe in English too)
pnpm test:changed   # the unit tests and the scripts' tests for what changed; the packages they import are built first when their build may be out of date (--dry: list them, --no-build: leave the builds alone)
pnpm e2e:changed    # only the e2e suites for what changed (--dry: list them, --base <ref>: compare with a ref)
pnpm e2e:changed:quick   # the same in Chromium only, without the setting variants
pnpm e2e:affected  # while working and before a push: only the suites of what changed, in Chromium, as a pull request's CI picks them (--dry: list them and why)
pnpm perf          # build, then frame pacing with the CPU slowed 4× (Chromium; before a release, on an M1 MacBook Air)
```

`e2e:changed` maps changed files to categories (components by their category entry point and imports, CSS by file name, docs pages by the category they show or the components they import, the docs stylesheet by the pages that use the classes on its changed lines) and runs the suites that cover those categories (the `// covers:` line in each file) in all three engines. The render matrix, edge cases, axe and reduced motion run once in Chromium. A change to something every category relies on (tokens, core behaviour, foundation) or to a file it cannot map runs everything. The base is the merge base with main on a branch, and uncommitted changes on main. Run the full `pnpm e2e` before a release. Every run writes each suite's full output to `tests/e2e/last-run.log` and names the failed suites last. A run serves the docs build on port 4173, or on the next free one up to 4189 when another run or a preview holds it (`E2E_PORT` sets it; a suite run by hand reads the same variable), and says when another e2e run shares the machine.

The docs site takes display settings from the URL (`?mode=dark&hc=1&rt=1&rm=1&motion=calm`). The gallery's `#/lab` page collects edge cases.

The design principles and decisions are in [`docs/design-language.md`](docs/design-language.md) (Korean).

## Known limits

- `docs/design-language.md` is in Korean, with an English summary at the top. The docs app is in English and Korean.
- Automated checks emulate touch and keyboard in desktop engines. The library has not yet been tested on real iOS and Android devices or with screen readers (VoiceOver, TalkBack).

## Contributing

**Issues are welcome; pull requests are not accepted for now.** The library is at an early stage and its design and API still change quickly, so the maintainer makes all code changes. This policy will be revisited once the library settles.

- **Bugs and ideas**: open a [GitHub issue](https://github.com/webispy/satin-glass/issues). A small example that shows the problem helps most; if you have found the cause or a fix, describe it there.
- **Security problems**: do not open an issue. [Report them privately](https://github.com/webispy/satin-glass/security/advisories/new); see [`SECURITY.md`](SECURITY.md).

You may fork the code and change it for your own use under the Apache License 2.0. See also the [code of conduct](CODE_OF_CONDUCT.md). [`CONTRIBUTING.md`](CONTRIBUTING.md) describes how the code is worked on.

## License

[Apache License 2.0](LICENSE). The license does not grant use of the name "Satin Glass" as a trademark (section 6).
