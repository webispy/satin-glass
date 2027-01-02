// The full verification run (vite preview of apps/docs/dist on :4173, or E2E_PORT). `pnpm e2e` builds first.
//
// What it checks:
//   render matrix: theme × contrast × reduce transparency × reduce motion, every page, desktop + phone
//   interactions, selection, display, data components & dashboard, many-item strips, wheels / time / weekdays /
//     navigation stack: behaviour of every component
//   every control, there and back: each control on each page operated and turned back, no page error or hang
//   reduced motion: in-app toggle and system setting
//   finger drags with real touch input: sheet, switch, slider, segmented control, tab bar, wheel fling, swipe back (Chromium)
//   release velocity: after a drag, Sheet, Drawer and navigation stack go on at the hand's speed (Chromium, touch)
//   edge cases: rapid repeats, mid-animation changes, bounds, disabled/refused, long text, touch, keyboard,
//     320 px reflow, open/close leftovers
//   axe: no accessibility violations of any impact (except named exemptions) on any page, nor with an overlay open
//   stylesheets split by category: every page computes the same with the per-category files in any order, with
//     each category's listed dependencies only, and with the layered build (Chromium)
//   concentric corners: boxes nested near a corner follow inner = outer − gap (Chromium)
//   no sideways scroll on any page at widths between the breakpoints; text spacing (WCAG 1.4.12) cuts no text (Chromium)
//   Arabic with URLs, numbers and code in it: the order drawn, truncation, copying, the caret
//   target size: pointer targets are 24 px, or spaced so a 24 px circle meets no other (Chromium)
//   focus visible: Tab through each page; the focused area must change, in all themes and forced colours (Chromium)
//   visual baselines: the header, the display settings, the overlays and dense content against PNGs made in CI's image (Chromium,
//     compared only with E2E_VISUAL=1; a failure's expected, actual and diff are kept in tests/e2e/failures/)
//   the A2UI gallery: every example of both versions, search, the media switch, an example stepped through
//   the 0.6 parts: column chooser, multiple combobox, filter bar, pill tabs, scatter chart
//   settings at the nearest boundary: nested themes, high contrast, reduced motion, reduce transparency in portals
//   message list frames (CPU ×4), momentum across updates, arrival timing (informational); performance (CPU ×4)
//   only when asked for: `pnpm perf`; the soak test (heap, detached nodes and listeners after many rounds), `pnpm soak`;
//   the axe scan with each popup of every page open (spec/axe-open.spec.mjs), in the nightly axe run
// Everything runs in all three engines (Chromium, WebKit, Firefox); the variants (motion personalities, dark / high
// contrast / reduced transparency, reduced motion) in Chromium. The suites read the docs in Korean; the full run
// (every engine) also runs the render matrix and the axe scan in English, in Chromium, where labels run longest.
//
// How — three phases, by how much a suite cares about the machine being busy:
//   1. checks   suites that only look at results (render matrix in shards, edge cases, many-item strips, data &
//               dashboard): every wait in them is "until it settles" or generous, so they run many at once
//               (E2E_JOBS, default CPU cores − 2, at most 16), all engines side by side.
//   2. motion   suites that also measure animation as it happens (frames drawn, how soon a menu opens, how a
//               selection slides): fewer at once (E2E_MOTION_JOBS, default 8), still all engines side by side.
//   3. timing   timing suites: one at a time, after a pause for the machine to go quiet. A timing suite that fails
//               runs once more — a real regression fails twice, a one-off stall does not; the summary says when a
//               pass needed the second run. `pnpm perf` and `pnpm soak` run their suites here, alone, without a second
//               run: the suite measures a case over its limit again itself.
//   A suite of the first two phases that fails runs once more too, alone, after they end. It
//   fails the run only when it fails again: a check thrown by a loaded machine (a click that found its target still
//   moving, a frame held too long) passes alone, while a regression fails both times. A pass on the second run is
//   no failure, but it is not hidden: the summary lists it, its first run is kept in tests/e2e/failures/, and
//   tests/e2e/flaky.json names it with the checks that failed first, for CI to show as a warning.
// Each suite's output is held back and printed whole when it ends (in full when it failed, its last line otherwise);
// all of it goes to tests/e2e/last-run.log, and the summary names the failed suites last.
//
// Environment:
//   E2E_JOBS=16 / E2E_MOTION_JOBS=8   how many suites run at once in phases 1 and 2
//   E2E_ENGINES=chromium              only these engines (comma-separated) — `pnpm e2e:quick` while iterating
//   E2E_ONLY=overflow                 only suites whose label contains this text (the timing phase is skipped then)
//   E2E_FILES=a.mjs,b.mjs             only these suites, every engine and variant; E2E_BROAD=c.mjs: these only once,
//                                     in Chromium. Set by `pnpm e2e:changed` (tests/e2e/changed.mjs); timing skipped
//                                     (E2E_FILES=perf.mjs, as `pnpm perf` sets it, or soak.mjs, `pnpm soak`, runs only that)
//   E2E_VERBOSE=1                     print every suite's full output
//   E2E_TIMING=0                      skip the timing phase (message list frames, momentum, arrival timing, performance): CI
//   E2E_SHARD=2/4                     run only the 2nd of 4 shares of the suites (CI: one share per runner; the timing
//                                     suites go with the first); a value that is not k/n with k from 1 to n ends
//                                     the run with an error
//   E2E_FULL=1                        E2E_ENGINES names one engine's part of the full run, not a quick run (CI on main)
//   E2E_LIST=1                        print the suites that would run (those of the timing phase too), with their
//                                     estimated time, and stop
//   E2E_SKIP=a.mjs,b.mjs              leave these suites out (CI: what an engine cannot measure on a shared runner)
//   E2E_REFERENCE=all                 spec/axe.spec.mjs scans every reference page, not a few samples; with E2E_FILES=spec/axe.spec.mjs in
//                                     Chromium, it runs in English too (the nightly axe run: nightly-axe.yml)
//   E2E_PORT=4180                     serve the docs on this port (unset: 4173, or the next free one up to 4189)
//   E2E_RETRY=0                       no suite runs a second time (any phase): a first failure stands
//   E2E_VISUAL=1                      compare the visual baselines (spec/visual.spec.mjs): only in CI's image, which
//                                     CI's e2e job and scripts/visual-baselines.sh run in; unset, that spec skips
//   E2E_PAGES=charts,lab              the suites that walk every docs page walk only these (tests/e2e/pages.mjs; set
//                                     by `pnpm e2e:affected` and a pull request's CI for a change that reaches only
//                                     some pages); the sharded ones run in fewer shares then, one page or more each
// A run these leave no suite for (a label no suite has, suites that run only in Chromium asked of another engine)
// ends with an error, not with "all 0 suites passed"; one share of a run that has suites may still hold none.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { availableParallelism, tmpdir } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
/* E2E_PAGES is read (and an unknown page refused) here once, before anything starts; the suites inherit it */
import { PAGES, ALL_PAGES, NARROWED, SITE_PAGES, SPECIMENS, walkShare } from './pages.mjs';
import { doneLine } from './webkit-report.mjs';
import { halves } from '../../scripts/e2e-times.mjs';

/* each engine once: a label names one suite in one engine (shards and the second run go by it) */
const ENGINES = [...new Set((process.env.E2E_ENGINES || 'chromium,webkit,firefox').split(',').map((s) => s.trim()).filter(Boolean))];
/* a name that is no engine (E2E_ENGINES=safari) would run nothing in it, or every suite with BROWSER set to it */
{
  const bad = ENGINES.filter((b) => !['chromium', 'webkit', 'firefox'].includes(b));
  if (bad.length || !ENGINES.length) { console.error(`E2E_ENGINES names no engine: ${bad.join(', ') || '(empty)'} (chromium, webkit, firefox)`); process.exit(1); }
}
/* E2E_FULL=1: one engine's part of the full run, as CI runs each engine in jobs of its own on main: Chromium's part
   then also holds what the full run does in Chromium only (the setting variants, English) */
const QUICK = !process.env.E2E_FULL && (!ENGINES.includes('webkit') || !ENGINES.includes('firefox'));
const ONLY = process.env.E2E_ONLY || '';
const list = (v) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : null);
const FILES = list(process.env.E2E_FILES), BROAD = list(process.env.E2E_BROAD), PICKED = !!(FILES || BROAD);
const SKIP = list(process.env.E2E_SKIP);
const JOBS = Math.max(1, Number(process.env.E2E_JOBS) || Math.min(16, availableParallelism() - 2));
const MOTION_JOBS = Math.max(1, Number(process.env.E2E_MOTION_JOBS) || Math.min(8, JOBS));
const VERBOSE = !!process.env.E2E_VERBOSE;

/* [label, script, env] */
const checks = [], motion = [];
const perEngine = (to, label, file) => { for (const b of ENGINES) to.push([`${label} · ${b}`, file, { BROWSER: b }]); };
const variants = (to, label, file, qs) => { if (!QUICK && ENGINES.includes('chromium')) for (const q of qs) to.push([`${label} · chromium ${q}`, file, { Q: q }]); };
/* the render matrix: the 8 visual setting combos (and two with reduce motion in Chromium) — ~3 combos per shard */
const sharded = (to, label, file, shardsFor) => { for (const b of ENGINES) { const n = shardsFor(b); for (let i = 1; i <= n; i++) to.push([`${label} · ${b}${n > 1 ? ` ${i}/${n}` : ''}`, file, { BROWSER: b, SHARD: `${i}/${n}` }]); } };

/* the strips' browsing (wheel latching, pan, fling) depends on real time between events: its own run, in the motion phase */
for (const b of ENGINES) checks.push([`many items (overflowing segmented / tab bar) · ${b}`, 'spec/overflow.spec.mjs', { BROWSER: b, OVF_PART: 'checks' }]);
/* every page at widths between the breakpoints (#817): arithmetic of layout, once, in Chromium */
if (ENGINES.includes('chromium')) checks.push(['no sideways scroll between the breakpoints · chromium', 'spec/overflow.spec.mjs', { OVF_PART: 'widths' }]);
for (const b of ENGINES) motion.push([`strip browsing (wheel, pan, fling) · ${b}`, 'spec/overflow.spec.mjs', { BROWSER: b, OVF_PART: 'browse' }]);
perEngine(checks, 'edge cases', 'spec/edge.spec.mjs');
perEngine(checks, 'right to left by the nearest dir', 'spec/rtl.spec.mjs');
/* Arabic with URLs, numbers and code in it: the order drawn, what is cut, what is copied, the caret */
perEngine(checks, 'right to left with other scripts in it', 'spec/rtl-mixed.spec.mjs');
perEngine(checks, 'sidebar: sections, attached, header and footer', 'spec/sidebar.spec.mjs');
perEngine(checks, 'status bar: groups, dividers, narrow widths, keys, menu', 'spec/statusbar.spec.mjs');
perEngine(checks, 'split view: looks, placements, handle, breakpoint, nesting', 'spec/splitview.spec.mjs');
perEngine(checks, 'shadow root: keys, overlays and focus return, forms, themes', 'spec/shadow-root.spec.mjs');
/* (it counts the frames of an interrupted move: with the motion suites, as task lists and the requests are, which
   count a row's and a fold's; Firefox read too few with other suites beside them, FLAKES.md) */
perEngine(motion, 'span chart: running bars, captions, focus rings, keys', 'spec/spanchart.spec.mjs');
/* heatmap (#34): ink contrast in four themes, keys, live region and tooltip, value labels that fit, sticky row names
   while scrolling at 390 px, forced colours */
perEngine(checks, 'heatmap', 'spec/heatmap.spec.mjs');
/* calendar heatmap (#591): the days' size and squares from 1,280 to 390 px, the latest week first (also right to left and
   with no script), the ring and the fade, the keys, the points between days, forced colours */
perEngine(checks, 'calendar heatmap', 'spec/calendar-heatmap.spec.mjs');
perEngine(checks, 'transitiongraph', 'spec/transitiongraph.spec.mjs');
perEngine(checks, 'sequencechart', 'spec/sequencechart.spec.mjs');
perEngine(checks, 'the docs site: three documents, header, page frame', 'spec/site.spec.mjs');
/* a reference entry's states side by side (#940): the ones drawn against the ones the pointer and the keyboard draw */
perEngine(checks, 'reference states', 'spec/reference-states.spec.mjs');
perEngine(checks, 'axe', 'spec/axe.spec.mjs');
sharded(checks, 'render matrix', 'spec/matrix.spec.mjs', (b) => (b === 'chromium' ? 3 : 2));
/* English, the default language, whose labels run longer: in the full run (every engine, no suites picked, not
   E2E_ONLY, not `e2e:changed` falling back to every suite), once, in Chromium (#3) */
if (!QUICK && !PICKED && !ONLY && !process.env.E2E_CHANGED && ENGINES.includes('chromium')) {
  for (let i = 1; i <= 3; i++) checks.push([`render matrix · chromium en ${i}/3`, 'spec/matrix.spec.mjs', { BROWSER: 'chromium', SHARD: `${i}/3`, E2E_LANG: 'en' }]);
  checks.push(['axe · chromium en', 'spec/axe.spec.mjs', { BROWSER: 'chromium', E2E_LANG: 'en' }]);
} else if (process.env.E2E_REFERENCE === 'all' && FILES?.includes('spec/axe.spec.mjs') && ENGINES.includes('chromium')) {
  /* the scan of every reference page asked for by name (nightly-axe.yml): in English as well */
  checks.push(['axe · chromium en', 'spec/axe.spec.mjs', { BROWSER: 'chromium', E2E_LANG: 'en' }]);
}
perEngine(checks, 'data components & dashboard', 'spec/data.spec.mjs');
perEngine(checks, 'focus ring contrast: stepper, loading table', 'spec/ring-contrast.spec.mjs');
perEngine(checks, 'settings decide at the nearest boundary', 'spec/settings.spec.mjs');
/* on paper (#890): the styles in every engine, the sheets themselves in Chromium, which alone writes a PDF */
perEngine(checks, 'print', 'spec/print.spec.mjs');
perEngine(checks, 'A2UI gallery', 'spec/a2ui.spec.mjs');
perEngine(checks, 'A2UI Satin catalog', 'spec/a2ui-satin.spec.mjs');
perEngine(checks, 'A2UI agent components', 'spec/a2ui-agent.spec.mjs');
/* every control on every page, there and back: no page error, no hang — by page in shares; phone width once, in Chromium */
/* six shares at 1280 and four at 390 px, dealt by each page's control count (spec/sweep.spec.mjs), so no share holds the run up */
/* with E2E_PAGES, no more shares than pages: a share with none would start a browser to pass empty */
/* at least one: with E2E_PAGES=reference alone there is no gallery page, and a share with none passes saying so */
const sharesOf = (n) => Math.max(1, Math.min(n, PAGES.length));
for (const b of ENGINES) for (let i = 1, n = sharesOf(6); i <= n; i++) checks.push([`every control, there and back · ${b} ${i}/${n}`, 'spec/sweep.spec.mjs', { BROWSER: b, SHARD: `${i}/${n}` }]);
if (ENGINES.includes('chromium')) for (let i = 1, n = sharesOf(4); i <= n; i++) checks.push([`every control, there and back · chromium 390 px ${i}/${n}`, 'spec/sweep.spec.mjs', { WIDTH: '390', SHARD: `${i}/${n}` }]);
/* the cascade is the same in every engine: the per-category stylesheet check runs once, in Chromium */
/* the longest suite, in three parts by page so they can run side by side */
if (ENGINES.includes('chromium')) for (let i = 1, n = sharesOf(3); i <= n; i++) checks.push([`stylesheets split by category · chromium ${i}/${n}`, 'spec/css-split.spec.mjs', { E2E_PART: `${i}/${n}` }]);
/* nested corners stay concentric (design-language.md 9): a static layout check, once, in Chromium */
if (ENGINES.includes('chromium')) checks.push(['concentric corners · chromium', 'spec/corners.spec.mjs', {}]);
/* pointer targets are 24 px or spaced (design-language.md 4, WCAG 2.5.8): a static layout check, once, in Chromium */
if (ENGINES.includes('chromium')) for (const w of ['1280', '390']) checks.push([`target size · chromium ${w} px`, 'spec/target-size.spec.mjs', { WIDTH: w }]);
/* text further apart, as a reader's style sheet may set it (WCAG 1.4.12): nothing cut, on every page, at 1280 and 390 px */
if (ENGINES.includes('chromium')) for (const w of ['1280', '390']) checks.push([`text spacing · chromium ${w} px`, 'spec/text-spacing.spec.mjs', { WIDTH: w }]);
/* the visual baselines (#38): the header, the display settings and the overlays, against PNGs made in CI's image;
   once, in Chromium, and compared only where E2E_VISUAL=1 says it is that image (elsewhere one SKIP) */
if (ENGINES.includes('chromium')) checks.push(['visual baselines · chromium', 'spec/visual.spec.mjs', {}]);
/* the docs in both languages (no Korean left in English pages, every option described): content, not rendering — once, in Chromium */
if (ENGINES.includes('chromium')) checks.push(['docs in both languages · chromium', 'spec/i18n.spec.mjs', {}]);
/* forced colours (#59): every control keeps an edge, every chosen thing looks chosen, on every page — Chromium emulates them */
if (ENGINES.includes('chromium')) checks.push(['forced colours: edges and chosen states · chromium', 'spec/forced-colours.spec.mjs', {}]);
perEngine(checks, 'blur budget', 'spec/blur-budget.spec.mjs');
/* text links: colour, underline, new-tab notice, focus over two lines (forced colours in Chromium) */
perEngine(checks, 'text links', 'spec/link.spec.mjs');
/* multi-line text fields grow with their text, sized by the browser and by the fallback, server markup included */
perEngine(checks, 'text areas that grow', 'spec/textarea.spec.mjs');
/* number fields: the locale's writing, steps, range, invalid text, the wheel */
perEngine(checks, 'number fields', 'spec/number.spec.mjs');
/* key-value lists: aligned labels, row heights, copying (and a refused copy), a cut value, stacking under 320 px */
perEngine(checks, 'key-value lists', 'spec/keyvalue.spec.mjs');
/* density: one screen at both densities, the heights the guide gives, 390 px */
perEngine(checks, 'density', 'spec/density.spec.mjs');
/* states: a table and a conversation through each state of a task, and the Icons guide's sizes */
perEngine(checks, 'states', 'spec/states.spec.mjs');
perEngine(checks, 'grid and container', 'spec/grid.spec.mjs');
perEngine(checks, 'small parts: card media, scroll fade, badge anchor, card header, interval plot, menu label, motion scope', 'spec/parts.spec.mjs');
/* code: inline size and colour, the block's head, scrolling, wrapping, copying (and a refused copy) */
perEngine(checks, 'code', 'spec/code.spec.mjs');
/* logs: following and pausing with the wheel and keys, Jump to end, the line in view kept through dropped lines and
   wrapping, search shown on both axes, the themes, 390 px, right to left */
perEngine(checks, 'logs', 'spec/logview.spec.mjs');
/* diffs: side by side and in one column (the 639/640 switch with a run open), 20 px lines, the fold button and the wrap
   toggle by keyboard, the end edge's fade, the rows as read, 390 and 320 px, the themes' contrast on the fills */
perEngine(checks, 'diffs', 'spec/diffview.spec.mjs');
/* trees: the keyboard (arrows, → and ←, Home and End, type-ahead by a Hangul initial), 36 px rows and the 20 px indent,
   the connectors' geometry and the focus ring over them, a folder that loads, a cut label's tooltip on focus, 390 and
   320 px, the ring on a chosen row's tint and the guides' colour in the four themes */
perEngine(checks, 'trees', 'spec/treeview.spec.mjs');
perEngine(checks, 'prose', 'spec/prose.spec.mjs');
perEngine(checks, 'messages', 'spec/message.spec.mjs');
/* sources: the citation chips (names, hit areas, the line), their card by keyboard, press, hover and touch, the list */
perEngine(checks, 'sources', 'spec/sources.spec.mjs');
/* versions: the pager's names, its line, what it says after a press and not after a retry, its ends, the themes */
perEngine(checks, 'versions', 'spec/versions.spec.mjs');
/* attachment cards: their layout with long and right-to-left names, the upload's fill, Retry by keyboard, the themes */
perEngine(checks, 'attachment cards', 'spec/attachment.spec.mjs');
/* streaming and thinking: the caret takes no room, Thinking's row, keyboard, clock and motion, the status said once */
perEngine(checks, 'streaming and thinking', 'spec/stream.spec.mjs');
/* tool calls: rows and their time column (both directions, without subgrid, a group's calls), names and descriptions,
   keyboard, the running clock, the opening motion, 390 px, the themes */
perEngine(checks, 'tool calls', 'spec/toolcall.spec.mjs');
perEngine(motion, 'task lists', 'spec/tasklist.spec.mjs');
perEngine(motion, 'approval and question requests', 'spec/requests.spec.mjs');
/* the composer: growth, the send keys and a Korean IME, Send → Stop keeping its place and focus, the blocked reason,
   the row at phone width, a file drag, right to left, the themes */
perEngine(checks, 'composer', 'spec/composer.spec.mjs');
/* commands and mentions (#23): the list's place, picking, whole deletion, Undo, the marks under the field's own text,
   phone width, right to left, forced colours */
perEngine(checks, 'composer suggestions', 'spec/composer-suggestions.spec.mjs');
/* the composer's ledge coming out and going back, frame by frame */
perEngine(motion, 'composer ledge (motion)', 'spec/composer-motion.spec.mjs');
perEngine(checks, 'message lists', 'spec/messagelist.spec.mjs');
/* the floating composer: its place and width, the room the list keeps at its end and the end kept as the card grows,
   the suggestions above it giving way to Jump to latest, 390 px and right to left */
perEngine(checks, 'composer dock', 'spec/composer-dock.spec.mjs');
/* the conversation example: both languages, 390 and 320 px with the usage sheet, send → stream → Stop, offline,
   the limit, a failed send and Retry */
perEngine(checks, 'conversation example', 'spec/conversation-example.spec.mjs');
perEngine(checks, 'agent workspace example: breakpoints, focus, conversations, the run', 'spec/workspace.spec.mjs');
/* keyboard focus visible in every theme and with forced colours (emulated in Chromium) */
/* one share per theme (five): as one suite it was the longest of the run */
if (ENGINES.includes('chromium')) for (let i = 1; i <= 5; i++) checks.push([`focus visible · chromium ${i}/5`, 'spec/focus.spec.mjs', { SHARD: `${i}/5` }]);
variants(checks, 'data components & dashboard', 'spec/data.spec.mjs', ['?motion=playful', '?mode=dark&hc=1&rt=1', '?rm=1']);

perEngine(motion, 'interactions', 'spec/interact.spec.mjs');
variants(motion, 'interactions', 'spec/interact.spec.mjs', ['?motion=calm', '?motion=playful', '?mode=dark&hc=1&rt=1', '?mode=light&hc=1']);
perEngine(motion, 'display & media', 'spec/display.spec.mjs');
variants(motion, 'display & media', 'spec/display.spec.mjs', ['?motion=playful', '?mode=dark&hc=1&rt=1', '?rm=1']);
perEngine(motion, 'selection components', 'spec/selection.spec.mjs');
variants(motion, 'selection components', 'spec/selection.spec.mjs', ['?motion=playful', '?mode=dark&hc=1&rt=1', '?rm=1']);
perEngine(motion, 'wheels, time & weekdays, navigation stack', 'spec/pickers.spec.mjs');
perEngine(motion, 'wheel lens motion (squeeze, knocks, pop)', 'spec/wheel-motion.spec.mjs');
perEngine(motion, 'date ranges', 'spec/range.spec.mjs');
variants(motion, 'date ranges', 'spec/range.spec.mjs', ['?motion=playful', '?mode=dark&hc=1&rt=1', '?rm=1']);
perEngine(motion, 'date and time', 'spec/datetime.spec.mjs');
variants(motion, 'date and time', 'spec/datetime.spec.mjs', ['?mode=dark&hc=1&rt=1', '?rm=1']);
/* the pickers as a bottom sheet on a narrow touch screen (#914): sizes, the tabs, the ways out, a range's band */
perEngine(motion, 'pickers in a sheet', 'spec/picker-sheet.spec.mjs');
perEngine(motion, 'a calendar swiped', 'spec/calendar-swipe.spec.mjs');
/* a theme's touch sizes (#913): every part's height off, on and by the pointer, hit areas, a panel in a portal */
perEngine(checks, 'touch sizes', 'spec/touch-sizes.spec.mjs');
perEngine(motion, '0.5 components', 'spec/v05.spec.mjs');
perEngine(checks, 'toasts clear of overlay handles', 'spec/toast-clear.spec.mjs');
perEngine(checks, 'the pile of toasts', 'spec/toast-pile.spec.mjs');
perEngine(checks, 'table column widths', 'spec/table-widths.spec.mjs');
perEngine(checks, 'table row details', 'spec/table-details.spec.mjs');
perEngine(checks, 'table child rows', 'spec/table-children.spec.mjs');
perEngine(checks, 'table row groups', 'spec/table-groups.spec.mjs');
perEngine(checks, 'charts: scaled, right to left, scrolled', 'spec/charts-review.spec.mjs');
perEngine(checks, 'charts: lines and points', 'spec/chart-marks.spec.mjs');
perEngine(checks, 'looks of glass, a day, a dot and a citation', 'spec/look-review.spec.mjs');
perEngine(checks, 'ribbon chart', 'spec/ribbonchart.spec.mjs');
perEngine(checks, 'scroll areas', 'spec/scroll-area.spec.mjs');
/* the 0.6 parts: their reads wait until things settle, but scatter springs and popover exits are motion, so 8 at once */
perEngine(motion, '0.6 parts', 'spec/v06.spec.mjs');
variants(motion, '0.5 components', 'spec/v05.spec.mjs', ['?motion=playful', '?mode=dark&hc=1&rt=1', '?rm=1']);
variants(motion, 'wheels, time & weekdays, navigation stack', 'spec/pickers.spec.mjs', ['?motion=playful', '?mode=dark&hc=1&rt=1', '?rm=1']);
perEngine(motion, 'reduced motion', 'spec/reduce-motion.spec.mjs');
/* finger drags with real touch input (CDP: Chromium only), in the motion phase — they follow the finger frame by frame */
if (ENGINES.includes('chromium')) motion.push(['finger drags (touch) · chromium', 'spec/touch.spec.mjs', {}]);
/* what follows a drag takes the hand's speed: Sheet, Drawer and navigation stack, frame by frame against the curve
   (CDP touch: Chromium only), in the motion phase */
if (ENGINES.includes('chromium')) motion.push(['release velocity (touch) · chromium', 'spec/release-velocity.spec.mjs', {}]);

/* E2E_TIMING=0: skip the timing phase (CI runners are shared machines; their timings say little). The timing suites
   run in Chromium: a run without it (one engine's part, E2E_ENGINES=webkit) has none */
const timing = ONLY || PICKED || process.env.E2E_TIMING === '0' || !ENGINES.includes('chromium') ? [] : [
  ['message list frames (Chromium, CPU ×4)', 'spec/messagelist.spec.mjs', { ML_PERF: '1' }],
  ['progress keeps momentum across updates', 'progress-tick.mjs', {}],
  ['arrival timing per personality (informational)', 'timing.mjs', {}],
];
/* the performance suite is in no run of its own accord (#253): `pnpm perf` asks for it by name, in Chromium, and it
   measures a case over its limit again itself, so it is not run a second time here */
const PERF = 'perf.mjs', SOAK = 'soak.mjs', AXE_OPEN = 'spec/axe-open.spec.mjs';
if (FILES?.includes(PERF) && ENGINES.includes('chromium') && process.env.E2E_TIMING !== '0') timing.push(['performance (Chromium, CPU ×4)', PERF, {}]);
/* and so with the soak test, which takes minutes (#817): `pnpm soak` */
if (FILES?.includes(SOAK) && ENGINES.includes('chromium') && process.env.E2E_TIMING !== '0') timing.push(['soak: heap, nodes and listeners after many rounds (Chromium)', SOAK, {}]);
/* and the axe scan with each popup open, which the nightly axe run asks for by name: in a share per theme */
if (FILES?.includes(AXE_OPEN) && ENGINES.includes('chromium')) for (const i of [1, 2]) checks.push([`axe with each popup open · chromium ${i}/2`, AXE_OPEN, { SHARD: `${i}/2` }]);
const NAMED = [PERF, SOAK, AXE_OPEN];   /* known though no run holds them unasked */
const only = (l) => l.filter(([label, file, env]) => {
  if (ONLY && !label.includes(ONLY)) return false;
  if (SKIP?.includes(file)) return false;
  if (!PICKED || FILES?.includes(file)) return true;
  return !!BROAD?.includes(file) && (env.BROWSER ?? 'chromium') === 'chromium' && !env.Q;
});

/* how long each suite takes, in seconds, by its label (times.json: a CI runner's times, as this runner's own logs give
   them; scripts/e2e-times.mjs reads them there and says how to refresh the file). The numbers size and deal the shares
   (below) and a pull request's jobs (scripts/ci-plan.mjs); they decide nothing a suite checks, and one that is far off
   makes the jobs end far apart. An engine with no number takes a third longer than Chromium; a suite with none, 60 s */
const TIMES = JSON.parse(readFileSync(new URL('./times.json', import.meta.url), 'utf8'));
/* E2E_SHARD, read once, as whole numbers: k/n with k from 1 to n, or unset. A share there is not (5/4, 0/4) would
   run nothing and pass, and a value not read as a share (2) would start the whole run on a runner meant to take a
   part of it; everything after goes by these two numbers, not by the text (01/1 is the first share of one) */
const SHARD = (() => {
  const raw = process.env.E2E_SHARD, m = /^(\d+)\/(\d+)$/.exec(raw || ''), k = Number(m?.[1]), n = Number(m?.[2]);
  if (!raw) return null;
  if (!m || !Number.isSafeInteger(n) || k < 1 || k > n) { console.error(`E2E_SHARD=${raw}: give the share as k/n, k from 1 to n (E2E_SHARD=2/4)`); process.exit(1); }
  return { k, n };
})();
/* with E2E_PAGES, the suites that walk every page take the share of their time spent walking (WALK, estimated)
   in proportion to the pages asked for; a sharded one is also split into fewer shares (FULL_SHARES), each of which
   then holds more of the walk. Never under 5 s: a browser still starts */
const WALK = { 'spec/matrix.spec.mjs': 1, 'spec/axe.spec.mjs': 1, 'spec/sweep.spec.mjs': 1, 'spec/css-split.spec.mjs': 1, 'spec/blur-budget.spec.mjs': 0.8, 'spec/i18n.spec.mjs': 0.9, 'spec/text-spacing.spec.mjs': 0.9, 'spec/corners.spec.mjs': 0.7, 'spec/target-size.spec.mjs': 0.8, 'spec/forced-colours.spec.mjs': 0.8, 'spec/edge.spec.mjs': 0.1 };
const FOCUS = JSON.parse((/within\((\[[^\]]*\])\)/.exec(readFileSync(new URL('./spec/focus.spec.mjs', import.meta.url), 'utf8'))?.[1] ?? '[]').replaceAll("'", '"'));
const FULL_SHARES = { 'spec/sweep.spec.mjs': (env) => (env.WIDTH ? 4 : 6), 'spec/css-split.spec.mjs': () => 3 };
const scale = (file, env) => {
  if (!NARROWED) return 1;
  /* spec/focus.spec.mjs walks the component pages of its own list that are asked for, or all of them when none is (read from it) */
  if (file === 'spec/focus.spec.mjs') return FOCUS.filter((id) => PAGES.includes(id)).length / FOCUS.length || 1;
  if (!WALK[file]) return 1;
  const shares = FULL_SHARES[file] ? FULL_SHARES[file](env) / Number((env.SHARD ?? env.E2E_PART).split('/')[1]) : 1;
  /* the render matrix and axe walk the reference's pages too (pages.mjs, WALK): with E2E_PAGES=reference they hold
     7 of the matrix's 30 pages and of axe's 26 (it skips the specimens), and took about a quarter of the whole walk's
     time when measured */
  const part = file === 'spec/matrix.spec.mjs' ? walkShare() : file === 'spec/axe.spec.mjs' ? walkShare(SPECIMENS) : PAGES.length / ALL_PAGES.length;
  return 1 - WALK[file] + WALK[file] * part * shares;
};
const timed = (parts, part) => {
  if (!NARROWED && parts[part]) return parts[part];
  /* some pages only (E2E_PAGES), or shares it was not timed in: the mean of its shares */
  const kind = (x) => x.replace(/\d+\/\d+$/, ''), like = Object.keys(parts).filter((x) => kind(x) === kind(part)).map((x) => parts[x]);
  return like.length ? like.reduce((t, x) => t + x, 0) / like.length : null;
};
const est = ([label, file, env]) => {
  const [suite, part] = halves(label), parts = TIMES[suite] ?? {};
  const secs = timed(parts, part) ?? (env.BROWSER && env.BROWSER !== 'chromium' ? (timed(parts, part.replace(env.BROWSER, 'chromium')) ?? 60) * 1.3 : 60);
  return Math.max(5, secs * scale(file, env));
};
/* What this run holds, decided once, for the checks below, the list (E2E_LIST) and the run itself: `picked` is what
   the settings leave of every phase, the timing suites too (E2E_SKIP leaves one of them out like any other), and
   `plan` this machine's share of it. The timing suites go with the first share */
/* the longest first: a heuristic, so that a phase is less likely to end waiting on one long suite started late. The
   times are not a schedule: which suites then run side by side, and how that slows them, is not in them */
const byTime = (l) => l.toSorted((a, b) => est(b) - est(a));
const picked = { checks: byTime(only(checks)), motion: byTime(only(motion)), timing: only(timing) };
/* E2E_SHARD=k/n: this machine runs the k-th of n shares (CI runs the shares on separate runners; every one computes the
   same split). The checks and the motion suites run one phase after the other, so each phase is dealt for itself: the
   longest first, to the share with the least of that phase so far. Then the share with the most motion goes with the
   one with the least checks, and so on, so that what one phase leaves uneven the other takes up */
const dealt = (l, n) => {
  const bins = Array.from({ length: n }, () => ({ secs: 0, labels: [] }));
  for (const s of l) {
    const to = bins.reduce((least, b) => (b.secs < least.secs ? b : least));
    to.secs += est(s); to.labels.push(s[0]);
  }
  return bins;
};
let mine = null;
if (SHARD) {
  /* shares past the number of suites would stay empty: no need to count them (n may be very large) */
  const n = Math.min(SHARD.n, Math.max(1, picked.checks.length + picked.motion.length));
  const a = dealt(picked.checks, n).sort((x, y) => x.secs - y.secs), b = dealt(picked.motion, n).sort((x, y) => y.secs - x.secs);
  /* the fullest first: with fewer suites than shares, the last ones are the empty ones */
  const shares = a.map((x, i) => ({ secs: x.secs + b[i].secs, labels: [...x.labels, ...b[i].labels] })).sort((x, y) => y.secs - x.secs);
  mine = new Set(shares[SHARD.k - 1]?.labels);
}
const share = (l) => (mine ? l.filter((s) => mine.has(s[0])) : l);
const plan = { checks: share(picked.checks), motion: share(picked.motion), timing: !SHARD || SHARD.k === 1 ? picked.timing : [] };

const results = [], logs = [];
const LOG = new URL('./last-run.log', import.meta.url);   /* every suite's whole output (git ignores *.log) */
if (!process.env.E2E_LIST) rmSync(LOG, { force: true });   /* a run that stops part way leaves no older run's log */
/* every failure is kept with what it ran under (engine and settings, how many suites ran at once, machine load, the
   commit), so a failure that passes on a rerun can still be traced: tests/e2e/FLAKES.md lists the ones under watch */
const FAILS = new URL('./failures/', import.meta.url);
const sha = (() => { try { return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim(); } catch { return '?'; } })();
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
const slug = (label) => label.replace(/[^\w]+/g, '-').slice(0, 80);
const keepFailure = (label, env, text, phaseJobs, at = stamp()) => {
  try {
    mkdirSync(FAILS, { recursive: true });
    /* with the run's settings that change what a suite checks, so that the record can be replayed as it ran */
    const shell = Object.fromEntries(['E2E_PAGES', 'E2E_REFERENCE', 'E2E_VISUAL'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
    const head = `suite: ${label}\nenv: ${JSON.stringify({ ...shell, ...env })}\njobs at once: ${phaseJobs}\nload: ${loadavg().map((x) => x.toFixed(1)).join(' ')}\ncommit: ${sha}\nat: ${new Date().toISOString()}\n\n`;
    writeFileSync(new URL(`${at}-${slug(label)}.log`, FAILS), head + text + '\n');
  } catch { /* keeping the record must never fail the run */ }
};
/* a failed spec's pictures (a screenshot comparison's expected, actual and diff, whichever it made) from its output
   folder, before that is removed: into failures/<at>-<suite>-attempt<N>/, by their paths there, so CI's upload of
   failures/ carries them, the first attempt's too when the second passes */
const keepShots = (label, out, attempt, at) => {
  try {
    const pngs = readdirSync(out, { recursive: true }).filter((f) => String(f).endsWith('.png'));
    if (!pngs.length) return;
    const to = join(fileURLToPath(FAILS), `${at}-${slug(label)}-attempt${attempt}`);
    for (const f of pngs) { mkdirSync(join(to, dirname(f)), { recursive: true }); copyFileSync(join(out, f), join(to, f)); }
    console.log(`${pngs.length} picture(s) of the failure kept in ${to}`);
  } catch (e) { console.warn(`warning: the pictures of ${label}'s failure were not all kept: ${e.message}`); /* never fails the run */ }
};
let phaseJobs = 1, kept = 0, phaseName = '';
const firstFails = new Map();   /* label -> how it failed the first time */
const flaky = [];   /* suites that passed on their second run */
const secs = (t) => `${((performance.now() - t) / 1000).toFixed(0)}s`;
/* a suite moved to Playwright Test (tests/e2e/spec, #60): its CLI on that one file (it reads a path as a pattern, so
   the path is escaped and anchored at its end), each run with an output folder of its own, as Playwright empties it;
   removed once the run's result is kept, and a folder that will not go is only warned about */
const PW_CLI = createRequire(import.meta.url).resolve('@playwright/test/cli');
const command = (file) => {
  if (!file.endsWith('.spec.mjs')) return { args: [`tests/e2e/${file}`] };
  /* a folder that cannot be made here is left to Playwright to make: the run goes on and its verdict is kept */
  let out;
  try { out = mkdtempSync(join(tmpdir(), 'satin-glass-e2e-pw-')); } catch { out = join(tmpdir(), `satin-glass-e2e-pw-${process.pid}-${performance.now().toFixed(0)}-${Math.random().toString(36).slice(2)}`); }
  return { args: [PW_CLI, 'test', '--config', 'tests/e2e/playwright.config.mjs', `${`tests/e2e/${file}`.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`], env: { E2E_PW_OUT: out }, out };
};
const OWN = { BROWSER: 'chromium', Q: '', SHARD: '', ML_PERF: '', WIDTH: '', OVF_PART: '', OVF_ONLY: '', OVF_WIDTHS: '', SANITY: '' };
const run = ([label, file, env], record = true) => new Promise((res) => {
  const t = performance.now(), out = [], how = command(file), attempt = firstFails.has(label) ? 2 : 1;
  /* Korean unless the suite is one of the English runs: an E2E_LANG left in the shell does not turn every suite */
  /* and so with the settings a suite is registered with (its engine, the page's query, its share): one left in the shell
     turned a Chromium suite into one that skips every check, and passed */
  const c = spawn('node', how.args, { env: { ...process.env, ...OWN, E2E_LANG: 'ko', ...env, ...how.env } });
  c.stdout.on('data', (d) => out.push(d)); c.stderr.on('data', (d) => out.push(d));
  /* close, not exit: exit can come while stdout or stderr still hold output (an error thrown in teardown, after the
     suite's summary line), and the log would end before it */
  c.on('close', (n, signal) => {
    const pass = n === 0, text = Buffer.concat(out).toString().trimEnd();
    console.log(`\n=== ${pass ? 'PASS' : 'FAIL'}  ${label}  (${secs(t)})`);
    /* the log also keeps the phase and how the suite ended, for CI to tell a failed check from a crash */
    logs.push(`=== ${pass ? 'PASS' : 'FAIL'}  ${label}  (${secs(t)})\n--- phase ${phaseName}, ${signal ? `signal ${signal}` : `exit ${n}`}\n${text}\n`);
    if (!pass) { const at = stamp(); kept++; keepFailure(label, env, text, phaseJobs, at); if (how.out) keepShots(label, how.out, attempt, at); }
    if (VERBOSE || !pass) console.log(text);
    else console.log(text.split('\n').pop());
    if (record) results.push([label, pass]);
    if (!pass) firstFails.set(label, { phase: phaseName, checks: [...new Set(text.split('\n').filter((l) => /^FAIL [^ ]/.test(l)).map((l) => l.slice(5)))], last: text.split('\n').filter((l) => l.trim()).pop() ?? '' });
    if (how.out) try { rmSync(how.out, { recursive: true, force: true }); } catch (e) { console.log(`warning: ${label}: could not remove ${how.out} (${e.message})`); }
    res(pass);
  });
});
const pool = async (list, n) => {
  const queue = [...list];
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => { while (queue.length) await run(queue.shift()); }));
};
const phase = async (name, list, n) => {
  if (!list.length) return;
  const t = performance.now();
  console.log(`\n##### ${name}: ${list.length} suites, ${n} at a time`);
  phaseJobs = n; phaseName = name.replace(/^\d+\/\d+ /, '');
  await pool(list, n);
  console.log(`\n##### ${name} done in ${secs(t)}`);
};

/* a suite asked for by name (E2E_FILES, E2E_BROAD) must be one this runner knows: one it does not (deleted, renamed,
   never registered) would run nothing and pass */
{
  /* a suite that runs only when asked for in E2E_FILES (performance, the soak test, axe with each popup open) is known
     whether or not this run's settings keep it (E2E_TIMING=0 drops the timing phase, and with it the first two; the
     check below then says nothing is left) */
  const known = new Set([...checks, ...motion, ...timing].map(([, file]) => file).concat(NAMED.filter((f) => FILES?.includes(f)))), asked = [...(FILES ?? []), ...(BROAD ?? [])];
  const unknown = asked.filter((f) => !known.has(f));
  if (unknown.length) { console.error(`E2E_FILES/E2E_BROAD name suites this runner does not run: ${unknown.join(', ')} (register them in tests/e2e/run.mjs)`); process.exit(1); }
}
/* …and what was asked for must leave a suite to run, or the run would end with "all 0 suites passed": a label no
   suite has (E2E_ONLY=overflw), suites that run once, in Chromium, asked of a run without it (E2E_ENGINES=webkit
   E2E_BROAD=spec/axe.spec.mjs), every suite asked for skipped. Counted before the suites are dealt into shares
   (`picked`, not `plan`): one share of a short run may well hold none, and passes */
if (![...picked.checks, ...picked.motion, ...picked.timing].length) {
  const set = ['E2E_ENGINES', 'E2E_ONLY', 'E2E_FILES', 'E2E_BROAD', 'E2E_SKIP', 'E2E_TIMING'].filter((k) => process.env[k]).map((k) => `${k}=${process.env[k]}`);
  console.error(`no suite to run with ${set.join(' ') || 'these settings'}`);
  process.exit(1);
}
if (NARROWED) console.log(`pages (E2E_PAGES): ${PAGES.join(', ') || '(no gallery page)'}, ${PAGES.length} of ${ALL_PAGES.length}${SITE_PAGES.length ? `, and the reference's ${SITE_PAGES.length}` : ''}, for the suites that walk every page`);
if (process.env.E2E_LIST) {
  /* E2E_LIST=1: print what would run (with the estimates), start nothing */
  const l = [...plan.checks, ...plan.motion, ...plan.timing];
  const lines = [...l.map((x) => `${String(Math.round(est(x))).padStart(4)}s  ${x[0]}`), `${l.length} suites, ~${Math.round(l.reduce((t, x) => t + est(x), 0))}s of suite time`];
  /* exit once the list is written: into a pipe a write may still be under way, and exit() drops the rest of it */
  process.stdout.on('error', () => process.exit(0));   /* a reader that has seen enough (`| head`) is no failure */
  await new Promise((done) => process.stdout.write(`${lines.join('\n')}\n`, done));
  process.exit(0);
}
/* The docs build is served from this process by Vite's own preview(), which returns once its server listens: the
   suites start then, not after a fixed pause (a busy CI runner took longer than 1.5 s, and the first suites of a
   shard ended on a refused connection). The port is E2E_PORT when set, and a port already taken ends the run here;
   unset, it is 4173 or, when another worktree's run or a preview left running holds that, the next free one up to
   4189 (4190 is one browsers refuse). Either way the suites are handed the port this server got, so they never test
   another server's build. */
const DOCS = fileURLToPath(new URL('../../apps/docs/', import.meta.url));
/* the three documents: the introduction, the gallery and the reference, each its own HTML file */
if (!['index.html', 'gallery/index.html', 'reference/index.html'].every((f) => existsSync(`${DOCS}dist/${f}`))) {
  console.error('apps/docs/dist is not built: `pnpm e2e` builds it, or run `pnpm build && pnpm --filter docs build`');
  process.exit(1);
}
const { preview: vitePreview } = await import(createRequire(`${DOCS}package.json`).resolve('vite'));
let preview;
/* ports every browser refuses to load (the Fetch standard's "bad ports" above 1024) */
const BLOCKED = [1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080];
const asked = process.env.E2E_PORT;
if (asked && (!/^\d+$/.test(asked) || +asked < 1024 || +asked > 65535 || BLOCKED.includes(+asked))) {
  console.error(`E2E_PORT=${asked}: give a port from 1024 to 65535 that browsers load (not ${BLOCKED.join(', ')})`);
  process.exit(1);
}
const ports = asked ? [+asked] : Array.from({ length: 17 }, (_, i) => 4173 + i);
/* "localhost" can reach 127.0.0.1 or ::1, and a server on one leaves the other free, so Vite would start beside it
   and the browser could reach either. A port counts as free only when both are; once Vite listens on one, the same
   build is served on the other too, so no server started later can take it. A machine without one of the two
   (no IPv6) has nothing to hold there. */
const { createServer } = await import('node:net');
const { createServer: httpServer } = await import('node:http');
const absent = (e) => e.code === 'EADDRNOTAVAIL' || e.code === 'EAFNOSUPPORT';
const inUse = () => Object.assign(new Error('port in use'), { code: 'EADDRINUSE' });
/* true: free (or that address does not exist here); false: in use; anything else (no permission) is an error */
const free = (port, host) => new Promise((done, fail) => {
  const t = createServer().once('error', (e) => (e.code === 'EADDRINUSE' ? done(false) : absent(e) ? done(true) : fail(e)))
    .once('listening', () => t.close(() => done(true))).listen(port, host);
});
let twin = null;
for (const [i, port] of ports.entries()) {
  try {
    if (!(await free(port, '127.0.0.1') && await free(port, '::1'))) throw inUse();
    preview = await vitePreview({ root: DOCS, logLevel: 'warn', preview: { port, strictPort: true, open: false } });
    const other = preview.httpServer.address()?.family === 'IPv6' ? '127.0.0.1' : '::1';
    twin = await new Promise((done) => {
      const s = httpServer(preview.middlewares);
      s.once('error', (e) => done(absent(e) ? null : false)).listen(port, other, () => done(s));
    });
    if (twin === false) { twin = null; await preview.close(); preview = null; throw inUse(); }
    process.env.E2E_PORT = String(port);
    break;
  } catch (e) {
    /* only a port in use moves on to the next one: any other failure (the config, a permission) is reported as is */
    if (e.code !== 'EADDRINUSE' && !/already in use/.test(e.message)) { console.error(`could not serve the docs: ${e.message}`); process.exit(1); }
    if (i === ports.length - 1) {
      console.error(`could not serve the docs on :${ports.length > 1 ? `${ports[0]}-${port}` : port} (${e.message}): stop the server holding the port, or set E2E_PORT to a free one`);
      process.exit(1);
    }
  }
}
console.log(`docs served on :${process.env.E2E_PORT}`);
/* another e2e run on the machine (another worktree or session) shares its CPU: the timing and motion suites read
   frames as they come, so they fail more often then (tests/e2e/FLAKES.md); say so up front */
try {
  const others = execSync('ps -Ao pid=,command=', { encoding: 'utf8' }).split('\n')
    .filter((l) => /^\s*\d+\s+(\S*\/)?node\s(.*\s)?\S*tests\/e2e\/run\.mjs(\s|$)/.test(l) && Number(l.trim().split(/\s+/)[0]) !== process.pid);
  if (others.length) console.log(`note: ${others.length} other e2e run(s) on this machine (pid ${others.map((l) => l.trim().split(/\s+/)[0]).join(', ')}): timing and motion suites may fail from the load`);
} catch { /* no ps: nothing to say */ }
/* last run's list of second-run passes goes now, so a run that stops early leaves none behind for CI to report */
try { rmSync(new URL('./flaky.json', import.meta.url), { force: true }); } catch { /* nothing to remove */ }
const t0 = performance.now();
try {
  console.log(`engines: ${ENGINES.join(', ')}`);
  if (SHARD) console.log(`shard ${SHARD.k} of ${SHARD.n}: ${mine.size} suites`);
  await phase('1/3 checks', plan.checks, JOBS);
  await phase('2/3 motion', plan.motion, MOTION_JOBS);
  /* each failed suite once more, alone, on a quieter machine */
  const failed = [...plan.checks, ...plan.motion].filter((x) => results.some(([l, o]) => l === x[0] && !o));
  if (failed.length && process.env.E2E_RETRY !== '0') {
    console.log(`\n##### once more, alone: ${failed.length} failed suite(s)`);
    await wait(3000);
    for (const s of failed) {
      const first = firstFails.get(s[0]);
      /* the phase as the first run had it: CI's WebKit step reads `--- phase motion, exit 1` for either run */
      phaseJobs = 1; phaseName = first?.phase ?? '?';
      console.log(`    … running "${s[0]}" once more, alone`);
      const again = await run(s, false);
      const at = results.findIndex(([l]) => l === s[0]);
      results[at] = [`${s[0]}${again ? ' (passed on the second run)' : ' (failed twice)'}`, again];
      if (again) flaky.push({ suite: s[0], phase: first?.phase, checks: first?.checks ?? [], last: first?.last ?? '' });
    }
  }
  if (plan.timing.length) {
    console.log('\n##### 3/3 timing: one at a time');
    await wait(5000);
    for (const s of plan.timing) {
      phaseJobs = 1; phaseName = 'timing';
      if (await run(s, false)) { results.push([s[0], true]); continue; }
      if (process.env.E2E_RETRY === '0' || s[1] === PERF || s[1] === SOAK) { results.push([s[0], false]); continue; }
      console.log(`    … running "${s[0]}" once more (a timing suite can be thrown by a one-off stall)`);
      const again = await run(s, false);
      results.push([`${s[0]}${again ? ' (passed on the second run)' : ''}`, again]);
      if (again) flaky.push({ suite: s[0], phase: 'timing', checks: firstFails.get(s[0])?.checks ?? [], last: firstFails.get(s[0])?.last ?? '' });
    }
  }
} finally { twin?.close(); await preview.close(); }
console.log(`\n=== summary (${secs(t0)})`);
/* failures last, so the end of the output names them (a `| tail` keeps them) */
for (const [l, okk] of [...results.filter(([, o]) => o), ...results.filter(([, o]) => !o)]) console.log(`${okk ? 'PASS' : 'FAIL'}  ${l}`);
const bad = results.filter(([, okk]) => !okk).length;
/* the run's own last line: a reader of the log knows by it that the run came to its end, and which run it was */
writeFileSync(LOG, `${logs.join('\n')}\n${doneLine(results.length, bad, process.env)}`);
/* suites that passed only on their second run, written for CI's warnings (git ignores flaky.json) */
const FLAKY = new URL('./flaky.json', import.meta.url);
writeFileSync(FLAKY, `${JSON.stringify({ commit: sha, engines: ENGINES, flaky }, null, 1)}\n`);
if (flaky.length) {
  console.log(`\n${flaky.length} suite(s) passed only on their second run (a stall, or a check that depends on timing):`);
  for (const f of flaky) console.log(`  ${f.suite}: ${f.checks.length ? f.checks.join('; ') : f.last}`);
}
console.log(`full output: ${fileURLToPath(LOG)}`);
if (kept) console.log(`${kept} failed run(s) kept in ${fileURLToPath(FAILS)}${bad ? '' : ' (they passed on a second try: record them in tests/e2e/FLAKES.md)'}`);
console.log(bad ? `${bad} suite(s) failed` : `all ${results.length} suites passed${QUICK ? ' (quick: not every engine)' : ''}`);
process.exit(bad ? 1 : 0);
