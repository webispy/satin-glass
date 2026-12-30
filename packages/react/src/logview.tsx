/* LogView (#25): long, streaming monospace output (a build log, a tool's output, a terminal's). It opens at the last line
   and follows it as lines arrive; the reader's move up leaves the end, and Jump to end (or End, or moving back down)
   follows again. Lines scroll sideways or wrap; above 200 lines only the lines around the view are mounted, so a
   hundred thousand lines stay as light as a hundred. Search finds every occurrence in every retained line, mounted or
   not; Copy copies every retained line. The app keeps the lines: it appends to stream and drops from the start to trim.

   Geometry. Not wrapped, a line is one row of the line height, so a line's place is arithmetic. The sideways extent
   comes from a column index of every retained line (tabs expanded to 8, East Asian wide characters as 2) times the
   measured advance of a digit; mounted rows that measure wider grow it. Wrapped, a line's height is estimated from the
   same columns and the columns that fit, then measured as it mounts (ResizeObserver); the estimates and measurements
   are summed into a table of offsets by absolute line number, so dropping lines from the start moves nothing.

   One owner writes the position. Following, the position is the end after every commit. Paused, the first line in
   view (by absolute number) and its distance from the view's top are the anchor: after a commit, or a row measured,
   the anchor row is found in the page and the position is put back so it stands where it stood. Only the reader's own
   moves change following: a change of position is the reader's only within a gesture (a wheel, a touch, a key, a
   pointer held on the scroller); any other (a clamp after lines were dropped, a resize, an app's own write) is put
   back.

   Rendering reads only what has been committed: the index of a render is built from the committed one without
   changing it (new columns go past the end the committed index reads), its counts are applied as it commits, and the
   listeners are the committed render's. */
import {
  forwardRef, memo, useEffect, useMemo, useRef, useState,
  type CSSProperties, type HTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { Button, IconButton } from './button';
import { SearchField } from './textfield';
import { ChevronDownIcon, CloseIcon, SearchIcon } from './icons';
import { useLocaleOf, useMessages, useWordLang } from './messages';
import { CopyGlyph, CopyStatus, ManualCopy, focusIn, useCopy } from './copy';
import { cx, useControllable, useIsoLayoutEffect, useStableId } from './utils';
import { holdsFocus, isFocused } from '@satin-glass/core';

type LogViewWords = {
  /** the title and the scroller's name when there is no `label` */
  log?: string;
  /** the Copy button's name */
  copy?: string;
  /** said once the lines are copied */
  copied?: string;
  /** said when the browser refuses to copy (a read-only field then offers the text) */
  copyFailed?: string;
  /** the name of the field that offers the text when the browser refuses to copy */
  field?: string;
  /** the wrap toggle's name */
  wrap?: string;
  /** the Search button's name, and the search field's name and placeholder */
  search?: string;
  /** the name of the button that closes the search */
  closeSearch?: string;
  /** the name of the button to the previous match (also Shift+Enter in the field) */
  previous?: string;
  /** the name of the button to the next match (also Enter in the field) */
  next?: string;
  /** the active match, said (the search bar shows "3 / 12"): "3 of 12, line 4,021" (the numbers formatted for the
      locale) */
  matches?: (n: number, count: number, line: number, formatted: { n: string; count: string; line: string }) => string;
  /** said and shown when nothing matches */
  noMatches?: string;
  /** the words on the button that goes back to the last line and follows it */
  jumpToEnd?: string;
  /** lines added since the reader left the end and still kept, after the jump button's words: "12 new lines" */
  newLines?: (count: number, formatted: string) => string;
  /** the button that draws every line, for the browser's Find, selection and a screen reader's reading cursor */
  showAll?: string;
};

export type LogViewProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** the lines, oldest first, plain text without line breaks (the app keeps them: append to stream, drop from the
      start to trim; escapes such as ANSI colours are the app's to strip) */
  lines: readonly string[];
  /** the number of the first line in `lines`; raise it by as many as are dropped from the start (default 1). A filtered
      log numbers its lines in sequence from here. For a new stream, give the LogView a new `key` */
  firstLine?: number;
  /** whether the view stays at the last line as lines arrive (controlled; see `defaultFollow`): the reader moving up
      asks for false; moving back down to the end, End or Jump to end asks for true (`onFollowChange`). With `false`,
      End and Jump to end still move to the last line once, and ask again each time */
  follow?: boolean;
  /** whether it follows at first, when `follow` is not set (default true); it opens at the last line either way */
  defaultFollow?: boolean;
  /** called with the new value when the reader leaves the end or comes back to it (once per change of mind; End and
      Jump to end ask each time) */
  onFollowChange?: (follow: boolean) => void;
  /** long lines wrap instead of scrolling sideways (controlled; see `defaultWrap`) */
  wrap?: boolean;
  /** whether long lines wrap at first, when `wrap` is not set (default false: one row per line, so columns stay
      aligned) */
  defaultWrap?: boolean;
  /** called with the new value when the wrap toggle is pressed */
  onWrapChange?: (wrap: boolean) => void;
  /** line numbers in a gutter beside the lines (default true; hidden from screen readers and excluded from text
      selection) */
  lineNumbers?: boolean;
  /** the Copy button in the header, which copies every retained line (default true; none while there are no lines) */
  copyable?: boolean;
  /** the Search button in the header, and Ctrl/Cmd+F with the focus in the log (default true; turned off while the
      search is open, it closes). Once Show all lines has drawn every line, Ctrl/Cmd+F is the browser's Find again */
  searchable?: boolean;
  /** the "Wrap lines" toggle in the header (default true, unlike CodeBlock's) */
  showWrapToggle?: boolean;
  /** the header's title and the scroller's name (default "Log"); an `aria-labelledby` or `aria-label` names the
      scroller instead */
  label?: string;
  /** the scroller's maximum height (a number is px; default 308: 15 lines of 20 px and the 8 px under the last, so
      the top line is whole while the log follows its end, unless a sideways scrollbar takes room); a short log is shorter */
  maxHeight?: number | string;
  /** mount only the lines around the view: true windows a log of any length, the default windows one of more than 200
      lines, false never does. A windowed log is rendered on the server as its last 50 lines; any other, whole */
  virtualize?: boolean;
  /** words of its own, over the locale's: the default title and name (`log`), the buttons' names (`search`, `wrap`,
      `copy`, `closeSearch`, `previous`, `next`), what is said after a copy and after a refused one (`copied`,
      `copyFailed`) and the refused copy's field (`field`), the active match and no matches (`matches`, `noMatches`),
      the jump button and its count (`jumpToEnd`, `newLines`), and Show all lines (`showAll`) */
  labels?: LogViewWords;
  /** the locale of the built-in words and the numbers (default: the theme's, else 'en-US') */
  locale?: string;
};

/* rendered whole up to this many lines; above it, only those around the view (and on the server, the last SLICE) */
const ALL_UP_TO = 200, SLICE = 50;
/* rows kept mounted beyond the view on each side, and the margin a scroll may use up before the window moves */
const OVER = 40, SLACK = 12;
/* moving down into this distance of the end follows again (MessageList's) */
const END_ZONE = 24;
/* a change of position within this long of a wheel, a touch or a key is the reader's (each move read extends it); after
   one that may scroll up, the view holds its own writes as long */
const GESTURE_MS = 400;
const ROW0 = 20, CH0 = 7.8;
const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);

/* ---- the columns a line takes: tabs to the next stop of 8, East Asian wide and fullwidth characters 2, combining
   marks 0. Plain ASCII without tabs, the common case, is its length */
const ASCII = /^[\x20-\x7e]*$/;
const wide = (c: number) => (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0x303e) || (c >= 0x3041 && c <= 0x33ff)
  || (c >= 0x3400 && c <= 0x4dbf) || (c >= 0x4e00 && c <= 0x9fff) || (c >= 0xa000 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3)
  || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6)
  || (c >= 0x1f300 && c <= 0x1f64f) || (c >= 0x1f900 && c <= 0x1f9ff) || (c >= 0x20000 && c <= 0x3fffd);
function columnsOf(s: string): number {
  if (ASCII.test(s)) return s.length;
  let col = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c === 9) col += 8 - (col % 8);
    else if ((c >= 0x300 && c <= 0x36f) || c === 0x200b || c === 0x200d || (c >= 0xfe00 && c <= 0xfe0f)) continue;
    else col += wide(c) ? 2 : 1;
  }
  return col;
}

/* ---- the index of the retained lines, by absolute number: their columns, and how many lines take each width (so the
   widest is known without a scan when the widest line is dropped). A render builds the next index from the committed
   one without changing it: the columns of new lines go past the committed index's last line (whose own columns it
   keeps aside), and the counts change by a delta applied as the render commits */
type Index = {
  run: number; lines: readonly string[]; first: number; last: number;
  base: number; cols: number[]; lastCols: number; maxCols: number;
  counts: Map<number, number>; keys: number[]; delta: Map<number, number> | null;
  /* the lines the kept ones were last compared with, one by one; null when that was done for these. `broken`: the
     comparison found a rewritten line, so the next index is another run. `drawn`: from the first to the
     last line mounted by the last commit, and by those before it since `since` */
  since: Held | null; broken: boolean; drawn: { s: number; e: number } | null;
};
type Held = Pick<Index, 'lines' | 'first' | 'last'>;
/* a longer log than this is not compared line by line at every batch of a stream, but this long after one (ms) */
const WALK = 10_000, WALK_MS = 200;
let runs = 0;
const colOf = (L: Index, a: number) => (a === L.last ? L.lastCols : L.cols[a - L.base]);
function rebuild(lines: readonly string[], first: number): Index {
  const n = lines.length, cols = new Array<number>(Math.max(0, n - 1)), counts = new Map<number, number>();
  let maxCols = 0, lastCols = 0;
  for (let i = 0; i < n; i++) {
    const c = columnsOf(lines[i]);
    if (i < n - 1) cols[i] = c; else lastCols = c;
    counts.set(c, (counts.get(c) ?? 0) + 1);
    if (c > maxCols) maxCols = c;
  }
  return { run: ++runs, lines, first, last: first + n - 1, base: first, cols, lastCols, maxCols, counts, keys: [...counts.keys()].sort((x, y) => x - y), delta: null, since: null, broken: false, drawn: null };
}
/* whether the lines from number `from` up to `to`, `to` left out, are the ones `was` has. Lines appended or trimmed
   keep their strings, so each line kept compares as the same string at once */
function kept(was: Held, lines: readonly string[], first: number, from: number, to: number): boolean {
  const old = was.lines;
  for (let i = from - first, j = from - was.first, end = to - first; i < end; i++, j++) if (lines[i] !== old[j]) return false;
  return true;
}
/* every line shared with `was`, but its last (which may be rewritten) */
const keptSince = (was: Held, lines: readonly string[], first: number) => kept(was, lines, first, Math.max(first, was.first), was.last);
/* the same lines as before: every line they share is the one it was (a line rewritten in the middle is a new run, so
   the search, its counts and its marks are made again). In a long log that lines are added to, that walk is put off
   ('later') unless `exact`: at CPU ×4 it took over a millisecond of every frame of a stream (#717) */
function sameRun(prev: Index, lines: readonly string[], first: number, exact: boolean): boolean | 'later' {
  if (prev.broken || first < prev.first) return false;
  /* lines taken away at the end (a filter): not a stream going on */
  const last = first + lines.length - 1;
  if (last < prev.last) return false;
  const shared = prev.last - first;   /* lines kept, the old last one (perhaps rewritten) left out */
  if (shared < 0) return first <= prev.last + 1;
  if (lines.length < shared) return false;
  const at = first - prev.first, since = prev.since;
  /* both ends and the middle first: the usual change of stream is caught without a walk */
  if (shared && (lines[0] !== prev.lines[at] || lines[shared - 1] !== prev.lines[at + shared - 1] || lines[shared >> 1] !== prev.lines[at + (shared >> 1)])) return false;
  const later = !exact && shared > WALK && last > prev.last;
  /* the lines `since` does not have, or has as its last, are compared at once */
  if (since && !kept(prev, lines, first, Math.max(first, since.last), prev.last)) return false;
  if (later) {
    /* and so are the mounted ones: a width or a height measured of a line is of the text it was last compared with,
       even when the line is rewritten and put back before the walk */
    const d = prev.drawn;
    return !d || kept(prev, lines, first, Math.max(first, d.s), Math.min(prev.last, d.e + 1)) ? 'later' : false;
  }
  if (!since && prev.lines === lines && at === 0) return true;
  return keptSince(since ?? prev, lines, first);
}
function update(prev: Index | null, lines: readonly string[], first: number, exact: boolean): Index {
  const same = prev && sameRun(prev, lines, first, exact);
  if (!prev || !same) return rebuild(lines, first);
  const since = same === 'later' ? prev.since ?? { lines: prev.lines, first: prev.first, last: prev.last } : null;
  if (prev.lines === lines && prev.first === first) return prev.since === since ? prev : { ...prev, since };
  const last = first + lines.length - 1;
  const delta = new Map<number, number>();
  const add = (c: number, d: number) => delta.set(c, (delta.get(c) ?? 0) + d);
  for (let a = prev.first; a < first && a <= prev.last; a++) add(colOf(prev, a), -1);
  let { cols, base } = prev;
  /* far behind (half a log dropped), the columns of the lines kept move to an array of their own */
  if (first - base > Math.max(4096, lines.length)) { cols = cols.slice(first - base, Math.max(first, prev.last) - base); base = first; }
  /* the old last line may have been rewritten: counted again with the new ones */
  const from = Math.max(first, prev.last);
  if (prev.last >= first) add(prev.lastCols, -1);
  let newMax = 0, lastCols = 0;
  for (let a = from; a <= last; a++) {
    const c = columnsOf(lines[a - first]);
    add(c, 1);
    if (c > newMax) newMax = c;
    if (a < last) cols[a - base] = c; else lastCols = c;
  }
  const count = (c: number) => (prev.counts.get(c) ?? 0) + (delta.get(c) ?? 0);
  /* the widest: the widest new line, or a wider width still held by some line. The widths are kept sorted, so the
     widths passed over are only those this change emptied (no more than the lines it dropped or rewrote) */
  let maxCols = newMax;
  for (let k = prev.keys.length - 1; k >= 0 && prev.keys[k] > newMax; k--) if (count(prev.keys[k]) > 0) { maxCols = prev.keys[k]; break; }
  return { run: prev.run, lines, first, last, base, cols, lastCols, maxCols, counts: prev.counts, keys: prev.keys, delta, since, broken: false, drawn: null };
}
function keyAt(keys: number[], c: number): number {
  let lo = 0, hi = keys.length;
  while (lo < hi) { const mid = lo + Math.floor((hi - lo) / 2); if (keys[mid] < c) lo = mid + 1; else hi = mid; }
  return lo;
}
function commitIndex(ix: Index) {
  if (!ix.delta) return;
  for (const [c, d] of ix.delta) {
    if (!d) continue;
    const had = ix.counts.has(c), v = (ix.counts.get(c) ?? 0) + d;
    if (v > 0) { ix.counts.set(c, v); if (!had) ix.keys.splice(keyAt(ix.keys, c), 0, c); }
    else if (had) { ix.counts.delete(c); ix.keys.splice(keyAt(ix.keys, c), 1); }
  }
  ix.delta = null;
}

/* ---- search: every occurrence of a literal text, ignoring case, by line and offset. Case is folded character by
   character, for the query and the line alike, so a character folds the same wherever it stands (Σ to σ, not to ς at
   a word's end) and keeps its length (İ stays İ), and offsets in the folded text are the line's. ASCII folds whole */
type Hit = { abs: number; s: number; e: number };
const PLAIN = /^[\x00-\x7f]*$/;
function fold(s: string): string {
  if (PLAIN.test(s)) return s.toLowerCase();
  let o = '';
  /* final sigma is sigma: ΟΣ, οσ and ος all fold alike */
  for (const ch of s) { const x = ch === 'ς' ? 'σ' : ch.toLowerCase(); o += x.length === ch.length ? x : ch; }
  return o;
}
function findIn(line: string, abs: number, q: string, out: Hit[]) {
  if (!q) return;
  const low = fold(line);
  for (let i = low.indexOf(q); i >= 0; i = low.indexOf(q, i + q.length)) out.push({ abs, s: i, e: i + q.length });
}
/* the matches kept by line: the lines with matches in order, the count before each (a running total that is never
   rebased, so dropping lines from the start is moving `head`), and each line's matches (the same array while the line
   is kept, so its row is not drawn again) */
type Found = { q: string; run: number; v: number; L: number[]; cum: number[]; head: number; total: number; by: Map<number, Hit[]>; to: number; lastText: string };
const noFound = (): Found => ({ q: '', run: 0, v: 0, L: [], cum: [], head: 0, total: 0, by: new Map(), to: 0, lastText: '' });
/* the first index at or after `lo` whose line is at least `a` */
function lowerBound(L: number[], a: number, lo: number): number {
  let hi = L.length;
  while (lo < hi) { const mid = lo + Math.floor((hi - lo) / 2); if (L[mid] < a) lo = mid + 1; else hi = mid; }
  return lo;
}
const cumAt = (F: Found, i: number) => (i < F.L.length ? F.cum[i] : F.total);
/* what a render's lines add to the matches kept: the lines past the last searched (and that one again if rewritten);
   the dropped ones let go. Applied as the render commits */
type FoundView = { base: number; from: number; fresh: Map<number, Hit[]>; freshL: number[]; head: number; cut: number; count: number; applied: boolean };
function viewOf(F: Found, L: Index): FoundView | null {
  if (!F.q || F.run !== L.run) return null;
  let from = F.to + 1;
  if (F.to >= L.first && F.to <= L.last && L.lines[F.to - L.first] !== F.lastText) from = F.to;
  from = Math.max(from, L.first);
  const fresh = new Map<number, Hit[]>(), freshL: number[] = [];
  let freshCount = 0;
  for (let a = from; a <= L.last; a++) {
    const arr: Hit[] = [];
    findIn(L.lines[a - L.first], a, F.q, arr);
    if (arr.length) { fresh.set(a, arr); freshL.push(a); freshCount += arr.length; }
  }
  const head = lowerBound(F.L, L.first, F.head), cut = lowerBound(F.L, from, head);
  return { base: F.v, from, fresh, freshL, head, cut, count: cumAt(F, cut) - cumAt(F, head) + freshCount, applied: false };
}
function applyView(F: Found, V: FoundView, L: Index) {
  if (V.applied || V.base !== F.v) return;
  for (let i = F.head; i < V.head; i++) F.by.delete(F.L[i]);
  for (let i = V.cut; i < F.L.length; i++) F.by.delete(F.L[i]);
  F.total = cumAt(F, V.cut); F.L.length = V.cut; F.cum.length = V.cut; F.head = V.head;
  for (const a of V.freshL) { const arr = V.fresh.get(a)!; F.L.push(a); F.cum.push(F.total); F.by.set(a, arr); F.total += arr.length; }
  F.to = L.last; F.lastText = L.lines.length ? L.lines[L.lines.length - 1] : '';
  if (F.head > 4096 && F.head * 2 > F.L.length) { F.L = F.L.slice(F.head); F.cum = F.cum.slice(F.head); F.head = 0; }
  F.v++; V.applied = true;
}
/* the number of matches kept, and the place of one among them (1-based; 0 if gone) */
const countOf = (F: Found) => F.total - cumAt(F, F.head);
function placeOf(F: Found, h: { abs: number; s: number }): number {
  const i = lowerBound(F.L, h.abs, F.head);
  if (i >= F.L.length || F.L[i] !== h.abs) return 0;
  const j = F.by.get(h.abs)!.findIndex((x) => x.s === h.s);
  return j < 0 ? 0 : F.cum[i] - cumAt(F, F.head) + j + 1;
}

/* ---- one line: its number in the gutter and its text, with its matches marked */
type RowProps = { abs: number; text: string; hits: Hit[] | undefined; active: number; numbered: boolean };
const Row = /* @__PURE__ */ memo(function Row({ abs, text, hits, active, numbered }: RowProps) {
  let body: ReactNode = text;
  if (hits?.length) {
    const parts: ReactNode[] = [];
    let at = 0;
    for (const h of hits) {
      if (h.s > at) parts.push(text.slice(at, h.s));
      parts.push(<mark key={h.s} className={cx('sg-logview__hit', h.s === active && 'sg-logview__hit--active')} data-active={h.s === active || undefined}>{text.slice(h.s, h.e)}</mark>);
      at = h.e;
    }
    if (at < text.length) parts.push(text.slice(at));
    body = parts;
  }
  return (
    <div className="sg-logview__line" data-line={abs}>
      {numbered && <span className="sg-logview__num" aria-hidden="true">{abs}</span>}
      <span className="sg-logview__text">{body}</span>
    </div>
  );
});

/* ---- the numbers, not wrapped: one column beside the rows that keeps to the start as they scroll sideways (one sticky
   element for the log, not one in every row: a sticky box per row cost about 2 ms a frame while streaming at CPU ×4,
   #253). Each number is a row's fixed height, with the same spacers as the rows. Wrapped, rows differ in height and
   nothing scrolls sideways, so each row carries its own number.
   The numbers come in blocks of NUMS lines keyed by where they start, so a render that moves the range or a spacer redraws
   only the blocks at the ends (all lines shown, an append would otherwise redraw every number) */
const NUMS = 64;
const Nums = /* @__PURE__ */ memo(function Nums({ s, e }: { s: number; e: number }) {
  const nums: ReactNode[] = [];
  for (let a = s; a <= e; a++) nums.push(<div key={a} className="sg-logview__num">{a}</div>);
  return nums;
});
const Gutter = /* @__PURE__ */ memo(function Gutter({ s, e, top, bottom }: { s: number; e: number; top: number; bottom: number }) {
  const nums: ReactNode[] = [];
  for (let k = Math.floor(s / NUMS) * NUMS; k <= e; k += NUMS) nums.push(<Nums key={k} s={Math.max(s, k)} e={Math.min(e, k + NUMS - 1)} />);
  return (
    <div className="sg-logview__gutter" aria-hidden="true">
      {top > 0 && <div className="sg-logview__spacer" style={{ height: top }} />}
      {nums}
      {bottom > 0 && <div className="sg-logview__spacer" style={{ height: bottom }} />}
    </div>
  );
});

/* 15 whole lines and the padding under the last (#609 R-113) */
const HEIGHT = 15 * 20 + 8;
const capStyle = (v: number | string | undefined): CSSProperties => ({ maxHeight: v === undefined ? HEIGHT : v });
/* a font family's name as CSS compares it: without its quotes, in any case */
const bareFamily = (s: string) => s.trim().replace(/^(["'])(.*)\1$/, '$2').toLowerCase();

type Listeners = { frame: (fromCommit?: boolean) => 'up' | 'down' | null; resize: (e: ResizeObserverEntry[]) => void; jump: () => void; catchUp: () => void; fonts: (e?: Event) => void };

/** Long, streaming monospace output: it opens at the last line and follows it as lines arrive until the reader moves
    up; lines scroll sideways or wrap; Search finds every occurrence in every line, and Copy copies every retained line.
    Above 200 lines only the lines around the view are mounted, so a long log stays light. */
export const LogView = /* @__PURE__ */ forwardRef<HTMLDivElement, LogViewProps>(function LogView(
  {
    lines, firstLine = 1, follow: followProp, defaultFollow = true, onFollowChange,
    wrap: wrapProp, defaultWrap = false, onWrapChange, lineNumbers = true, copyable = true, searchable = true,
    showWrapToggle = true, label, maxHeight, virtualize, labels = {}, locale,
    className, style, onKeyDown, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledby, ...rest
  }, ref,
) {
  const loc = useLocaleOf(locale);
  const words = useMessages(loc).logView;
  /* the built-in words in another language than the page's say so; the app's own keep the page's */
  const langOf = useWordLang(locale), word = (key: keyof typeof labels & keyof typeof words) => langOf(labels[key], words, key);
  const nf = useMemo(() => new Intl.NumberFormat(loc), [loc]);
  const fmt = (x: number) => nf.format(x);
  /* line numbers stay safe integers to the last line (a larger one could not be counted on by one): the last may be
     MAX_SAFE_INTEGER itself */
  const first = Math.min(Number.MAX_SAFE_INTEGER - Math.max(0, lines.length - 1), Math.max(Number.MIN_SAFE_INTEGER, Math.floor(Number.isFinite(firstLine) ? firstLine : 1)));
  const n = lines.length, last = first + n - 1;
  const [wrap, setWrap] = useControllable(wrapProp, defaultWrap, onWrapChange);
  const titleId = useStableId('sg-log');

  /* ---- the index: this render's, from the committed one (committed with the render) */
  const ixRef = useRef<Index | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  /* an open search shows its marks by the lines' text: compared at every change */
  const [walked, setWalked] = useState(0);
  const ix = useMemo(() => update(ixRef.current, lines, first, searchOpen), [lines, first, searchOpen, walked]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* the walk a stream put off, over the committed lines: one that finds a rewritten line has the index made again */
  const walk = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), walkDue = useRef(0);
  const walkNow = () => {
    walk.current = undefined; walkDue.current = 0;
    const L = ixRef.current;
    if (!L?.since) return;
    if (keptSince(L.since, L.lines, L.first)) L.since = null;
    else { L.broken = true; setWalked((v) => v + 1); }
  };
  const walkLater = () => {
    if (walk.current !== undefined || !ixRef.current?.since) return;
    walkDue.current ||= now() + WALK_MS;
    const left = walkDue.current - now();
    /* overdue: the log was hidden in the meantime (Activity), and its timer with it */
    if (left <= 0) walkNow(); else walk.current = setTimeout(walkNow, left);
  };
  useIsoLayoutEffect(() => () => { clearTimeout(walk.current); walk.current = undefined; }, []);

  /* ---- what is mounted */
  const [all, setAll] = useState(false);
  const windowed = (virtualize ?? n > ALL_UP_TO) && !all;
  /* false on the server and while hydrating: the last lines with no spacer above them, as the server wrote them */
  const [installed, setInstalled] = useState(false);
  const [win, setWin] = useState<{ s: number; e: number } | null>(null);
  const [, setVer] = useState(0);
  const bump = () => setVer((v) => v + 1);

  /* ---- following: the reader's intent (MessageList's rules) */
  const controlled = followProp !== undefined;
  const [inner, setInner] = useState(defaultFollow);
  const following = controlled ? followProp! : inner;
  const followRef = useRef(following);
  const asked = useRef<boolean | null>(null);
  useEffect(() => { asked.current = null; }, [following]);
  /* a change of mind is asked once; End and Jump to end ask each time (a parent may have declined the last) */
  const request = (v: boolean, again = false) => {
    if (!again && (v === followRef.current || asked.current === v)) return;
    asked.current = v;
    if (!controlled) setInner(v);
    onFollowChange?.(v);
  };

  /* ---- the page's measurements */
  const scroller = useRef<HTMLDivElement | null>(null), body = useRef<HTMLDivElement | null>(null);
  const geo = useRef({ row: ROW0, ch: CH0, avail: 80, w: 0, h: 0, font: '' });
  /* wrapped: measured heights by absolute line, and the table of offsets (pre[a - preBase] is the top of line a in a
     log that began at preBase), valid up to preTo; invalid from preDirty. A cache, kept for the index it was built
     for: another index (a newer render's, or the committed one again) makes it good only above the lower last line */
  const tall = useRef(new Map<number, number>());
  const pre = useRef<Float64Array>(new Float64Array(1));
  const preIx = useRef<Index | null>(null);
  const preBase = useRef(first), preTo = useRef(first - 1), preDirty = useRef(first);
  const invalidate = (from: number) => { if (from < preDirty.current) preDirty.current = Math.max(preBase.current, from); };
  const heightOf = (a: number) => {
    if (!wrap) return geo.current.row;
    const m = tall.current.get(a);
    if (m !== undefined) return m;
    return Math.max(1, Math.ceil((colOf(ix, a) ?? 0) / Math.max(1, geo.current.avail))) * geo.current.row;
  };
  /* the top of line a, from the top of the first retained line */
  const topOf = (a: number): number => {
    const f = ix.first, lastA = ix.last;
    if (!wrap) return (a - f) * geo.current.row;
    const p0 = preIx.current;
    if (p0 !== ix) {
      if (!p0 || p0.run !== ix.run) { preBase.current = f; preDirty.current = f; preTo.current = f - 1; }
      /* good only above the committed last line: lines after it may be another render's that never committed */
      else invalidate(Math.min(ixRef.current && ixRef.current.run === ix.run ? ixRef.current.last : p0.last, p0.last, lastA));
      preIx.current = ix;
    }
    /* compacted far behind, or moved past this render's first line by a render that never committed: started again */
    if (preBase.current > f || f - preBase.current > Math.max(65536, lastA - f + 1)) { preBase.current = f; preDirty.current = f; preTo.current = f - 1; }
    const want = Math.min(Math.max(a, f), lastA + 1);
    if (preDirty.current < want || preTo.current < want - 1) {
      const from = Math.max(preBase.current, Math.min(preDirty.current, preTo.current + 1)), size = lastA - preBase.current + 2;
      if (pre.current.length < size) { const grown = new Float64Array(Math.max(size, pre.current.length * 2)); grown.set(pre.current.subarray(0, from - preBase.current + 1)); pre.current = grown; }
      const p = pre.current;
      for (let x = from; x <= lastA; x++) p[x - preBase.current + 1] = p[x - preBase.current] + heightOf(x);
      preTo.current = lastA; preDirty.current = lastA + 1;
    }
    return pre.current[want - preBase.current] - pre.current[f - preBase.current];
  };
  const totalH = () => (n ? topOf(last + 1) : 0);
  /* the line at y (from the top of the first retained line) */
  const lineAt = (y: number): number => {
    if (!n) return first;
    if (!wrap) return Math.min(last, Math.max(first, first + Math.floor(y / geo.current.row)));
    topOf(last + 1);
    let lo = first, hi = last;
    const f0 = pre.current[first - preBase.current];
    while (lo < hi) { const mid = lo + Math.floor((hi - lo + 1) / 2); if (pre.current[mid - preBase.current] - f0 <= y) lo = mid; else hi = mid - 1; }
    return lo;
  };

  /* ---- the window of mounted lines */
  const anchor = useRef<{ a: number; off: number } | null>(null);
  const holdUntil = useRef(0), gestureAt = useRef(-Infinity), dragging = useRef(false), toTail = useRef(false), cut = useRef(false);
  const held = () => dragging.current || now() < holdUntil.current;
  const readerMoving = () => dragging.current || now() - gestureAt.current < GESTURE_MS;
  const tail = () => following && !searchOpen;
  const windowFor = (atEnd: boolean): { s: number; e: number } => {
    const vh = geo.current.h || HEIGHT;
    if (atEnd) return { s: Math.max(first, lineAt(Math.max(0, totalH() - vh)) - OVER), e: last };
    const at = Math.max(first, Math.min(last, anchor.current?.a ?? first));
    return { s: Math.max(first, at - OVER), e: Math.min(last, lineAt(topOf(at) + vh) + OVER) };
  };
  let range: { s: number; e: number };
  if (!windowed) range = { s: first, e: last };
  else if (!installed) range = { s: Math.max(first, last - SLICE + 1), e: last };
  else if (toTail.current || (tail() && !held())) range = windowFor(true);
  else {
    /* the window set as the view last moved, unless it no longer holds the view (it was the end's, lines were dropped
       from under it, or the view grew taller) */
    const at = anchor.current?.a ?? first;
    range = win ? { s: Math.max(first, win.s), e: Math.min(last, win.e) } : windowFor(false);
    if (range.s > range.e || at < range.s || range.e < Math.min(last, lineAt(topOf(Math.max(first, at)) + (geo.current.h || HEIGHT)))) range = windowFor(false);
  }

  /* ---- search: the matches kept (committed), and what this render's lines add to them */
  const found = useRef<Found>(noFound());
  const [foundVer, setFoundVer] = useState(0);
  const view = useMemo(() => viewOf(found.current, ix), [ix, foundVer]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [query, setQuery] = useState('');
  const [act, setAct] = useState<Hit | null>(null);
  const [said, setSaid] = useState<{ text: string; lang?: string }>({ text: '' });   /* with the language it was said in */
  const fieldRef = useRef<HTMLInputElement | null>(null), searchBtn = useRef<HTMLButtonElement | null>(null), searchRow = useRef<HTMLDivElement | null>(null);
  const reveal = useRef<Hit | null>(null);
  /* a new query still settling: lines that arrive are not marked with the old one (the commit runs the new one) */
  const stale = searchOpen && fold(query) !== found.current.q;
  const hitsOf = (a: number) => (view && !view.applied && a >= view.from ? (stale ? undefined : view.fresh.get(a)) : found.current.by.get(a));
  /* the count and the active match's place, as this render shows them */
  const shownCount = view && !view.applied ? view.count : countOf(found.current);
  const shownPlace = (h: Hit | null): number => {
    if (!h) return 0;
    const F = found.current;
    if (!view || view.applied) return placeOf(F, h);
    if (h.abs >= view.from) {
      const before = view.freshL.filter((a) => a < h.abs).reduce((s, a) => s + view.fresh.get(a)!.length, 0);
      const j = view.fresh.get(h.abs)?.findIndex((x) => x.s === h.s) ?? -1;
      return j < 0 ? 0 : view.count - [...view.fresh.values()].reduce((s, x) => s + x.length, 0) + before + j + 1;
    }
    const i = lowerBound(F.L, h.abs, view.head);
    if (i >= view.cut || F.L[i] !== h.abs) return 0;
    const j = F.by.get(h.abs)!.findIndex((x) => x.s === h.s);
    return j < 0 ? 0 : F.cum[i] - cumAt(F, view.head) + j + 1;
  };
  const position = (h: Hit) => {
    const F = found.current, k = placeOf(F, h), c = countOf(F);
    return (labels.matches ?? words.matches)(k, c, h.abs, { n: fmt(k), count: fmt(c), line: fmt(h.abs) });
  };
  /* a match chosen (even the one already active, a sole match after the view moved away) is shown again */
  const [revealN, setRevealN] = useState(0);
  const choose = (h: Hit | null) => {
    setAct(h);
    setRevealN((k) => k + 1);
    setSaid(h ? { text: position(h), lang: word('matches') } : found.current.q ? { text: labels.noMatches ?? words.noMatches, lang: word('noMatches') } : { text: '' });
    reveal.current = h;
  };
  /* every retained line searched for the query (committed lines); the match shown first is the first at or after the
     view's top, else the nearest above it */
  const runSearch = (raw: string) => {
    const L = ixRef.current;
    const F = noFound();
    F.v = found.current.v + 1;
    F.q = fold(raw);
    if (L && F.q) {
      F.run = L.run;
      for (let i = 0; i < L.lines.length; i++) {
        const arr: Hit[] = [];
        findIn(L.lines[i], L.first + i, F.q, arr);
        if (arr.length) { F.L.push(L.first + i); F.cum.push(F.total); F.by.set(L.first + i, arr); F.total += arr.length; }
      }
      F.to = L.last; F.lastText = L.lines.length ? L.lines[L.lines.length - 1] : '';
    }
    found.current = F;
    setFoundVer((v) => v + 1);
    if (!F.q) { setAct(null); setSaid({ text: '' }); return; }
    const i = lowerBound(F.L, anchor.current?.a ?? (L?.first ?? first), 0);
    choose(i < F.L.length ? F.by.get(F.L[i])![0] : F.L.length ? F.by.get(F.L[F.L.length - 1])!.at(-1)! : null);
  };
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = () => searchOpen && fold(query) !== found.current.q;
  /* typing settles */
  useEffect(() => {
    if (!searchOpen) return;
    if (fold(query) === found.current.q) return;
    searchTimer.current = setTimeout(() => runSearch(query), 150);
    return () => clearTimeout(searchTimer.current);
  }, [query, searchOpen]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* the lines were replaced by others (a new run): searched again */
  useEffect(() => {
    if (searchOpen && found.current.q && found.current.run !== ix.run) runSearch(query);
  }, [ix.run]);   // eslint-disable-line react-hooks/exhaustive-deps
  const step = (by: 1 | -1) => {
    /* a query still settling: searched at once, its first match shown */
    if (pending()) { clearTimeout(searchTimer.current); runSearch(query); return; }
    const F = found.current;
    if (!countOf(F)) return;
    const firstHit = () => F.by.get(F.L[F.head])![0], lastHit = () => F.by.get(F.L[F.L.length - 1])!.at(-1)!;
    let next: Hit;
    const i = act ? lowerBound(F.L, act.abs, F.head) : -1;
    if (!act || i >= F.L.length || F.L[i] !== act.abs) next = by > 0 ? firstHit() : lastHit();
    else {
      const arr = F.by.get(act.abs)!, j = arr.findIndex((x) => x.s === act.s) + by;
      if (j >= 0 && j < arr.length) next = arr[j];
      else if (by > 0) next = i + 1 < F.L.length ? F.by.get(F.L[i + 1])![0] : firstHit();
      else next = i - 1 >= F.head ? F.by.get(F.L[i - 1])!.at(-1)! : lastHit();
    }
    choose(next);
  };
  const openSearch = () => {
    flushSync(() => setSearchOpen(true));
    fieldRef.current?.focus();
    fieldRef.current?.select();
  };
  const closeSearch = (focusTo: HTMLElement | null = searchBtn.current) => {
    clearTimeout(searchTimer.current);
    setSearchOpen(false); setAct(null); setSaid({ text: '' });
    found.current = { ...noFound(), v: found.current.v + 1 };
    setFoundVer((v) => v + 1);
    focusTo?.focus();
  };
  /* turned off while open: closed (the focus, if it was in the search, to the log) */
  useEffect(() => {
    if (!searchable && searchOpen) closeSearch(holdsFocus(searchRow.current) ? scroller.current : null);
  }, [searchable]);   // eslint-disable-line react-hooks/exhaustive-deps
  const onFieldKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
  };
  /* Escape anywhere in the search (the field or its buttons) closes it */
  const onSearchKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape' || e.nativeEvent.isComposing) return;
    e.preventDefault(); e.stopPropagation();
    closeSearch();
  };

  /* ---- copy: a snapshot of every retained line at the press */
  const { state: copied, copy, dismiss, forget } = useCopy();
  const pressedFrom = useRef<Element | null>(null), copyBtn = useRef<HTMLButtonElement | null>(null);
  const canCopy = copyable && n > 0;
  /* a log cleared, or no longer to be copied, takes with it what a copy of it shows and one the browser has yet to answer */
  const state = canCopy ? copied : null;
  useEffect(() => { if (!canCopy) forget(() => false); }, [canCopy, forget]);
  const refused = state && !state.ok ? state : null;
  /* the field went with the focus in it: to the log itself */
  const manualHeld = useRef(false);
  useIsoLayoutEffect(() => {
    const had = manualHeld.current, el = scroller.current, at = el && focusIn(el);
    manualHeld.current = false;
    if (had && !canCopy && (!at || at === el.ownerDocument.body)) el?.focus({ preventScroll: true });
  }, [canCopy, refused?.n]);
  /* the field to copy by hand is drawn again only for a new refusal (its text is the whole log) */
  const manual = useMemo(() => refused && (
    <ManualCopy key={refused.n} className="sg-logview__manual" text={refused.text} name={labels.field ?? words.field} lang={word('field')} from={pressedFrom} held={manualHeld}
      onDone={(back) => { dismiss(refused.n); if (back) copyBtn.current?.focus(); }} />
  ), [refused?.n, labels.field, words.field, word('field')]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- the jump button and the count of lines since the reader left (those still kept) */
  const [below, setBelow] = useState(false);
  const leftAt = useRef<number | null>(null);
  const since = following || leftAt.current === null ? 0 : Math.max(0, last - Math.max(leftAt.current, first - 1));
  const shown = installed && !following && below;
  const jumpRef = useRef<HTMLButtonElement | null>(null);
  /* the jump button leaving with the focus on it (whatever removed it): the focus goes to the scroller */
  const refocus = useRef(false);
  if (!shown && typeof document !== 'undefined' && isFocused(jumpRef.current)) refocus.current = true;

  /* ---- writing the position (the one owner): the position it leaves is recorded, so it is never the reader's move */
  const lastTop = useRef(0), lastH = useRef(0);
  const writeTop = (v: number) => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    const to = Math.max(0, Math.min(max, v));
    if (Math.abs(el.scrollTop - to) > 0.5) el.scrollTop = to;
    lastTop.current = el.scrollTop; lastH.current = el.scrollHeight;
  };
  const baseOf = () => body.current?.offsetTop ?? 0;
  /* the room under the last line that the jump button covers, there while it shows */
  const room = useRef<HTMLDivElement | null>(null);
  const clearance = () => room.current?.offsetHeight ?? 0;
  /* the distance to the end of the lines, from their own end and not from the room's: the button shows by it, so it must
     be the same with the button and without. Never more than is left to scroll (sizes are read in whole pixels) */
  const toGo = () => {
    const el = scroller.current, b = body.current;
    if (!el || !b) return 0;
    const end = b.offsetTop + b.offsetHeight + (parseFloat(getComputedStyle(el).paddingBottom) || 0);
    return Math.min(end, el.scrollHeight) - el.clientHeight - el.scrollTop;
  };
  /* the anchor from the position: the first line in view and its distance from the view's top, read from the rows
     drawn (the estimates may not yet match them, just after wrapping), from the estimates when the view's top is over
     a spacer */
  const takeAnchor = () => {
    const el = scroller.current;
    if (!el || !n) return;
    const vt = el.getBoundingClientRect().top;
    const rows = body.current?.querySelectorAll<HTMLElement>('.sg-logview__line');
    if (rows && rows.length) {
      const r0 = rows[0].getBoundingClientRect(), rn = rows[rows.length - 1].getBoundingClientRect();
      if (r0.top <= vt + 0.5 && rn.bottom > vt + 0.5) {
        let lo = 0, hi = rows.length - 1;
        while (lo < hi) { const mid = lo + Math.floor((hi - lo) / 2); if (rows[mid].getBoundingClientRect().bottom > vt + 0.5) hi = mid; else lo = mid + 1; }
        anchor.current = { a: Number(rows[lo].dataset.line), off: rows[lo].getBoundingClientRect().top - vt };
        return;
      }
    }
    const y = el.scrollTop - baseOf();
    const a = lineAt(Math.max(0, y));
    anchor.current = { a, off: topOf(a) - y };
  };
  /* the anchor row back where it stood (found in the page: its true place, whatever the estimates) */
  const putBack = () => {
    const el = scroller.current, an = anchor.current;
    if (!el || !an) return;
    const row = el.querySelector<HTMLElement>(`[data-line="${an.a}"]`);
    if (!row) { if (an.a < first) { anchor.current = { a: first, off: 0 }; writeTop(baseOf()); } return; }
    const at = row.getBoundingClientRect().top - el.getBoundingClientRect().top;
    if (Math.abs(at - an.off) > 0.5) writeTop(el.scrollTop + at - an.off);
  };
  const toEnd = () => {
    const el = scroller.current;
    if (el) writeTop(el.scrollHeight - el.clientHeight);
  };
  /* the probe's line height and digit advance, and the columns that fit: true when any changed (a font arrived, the
     gutter or the width changed) */
  const measure = () => {
    const el = scroller.current, b = body.current;
    if (!el || !b) return false;
    const probe = b.querySelector<HTMLElement>('.sg-logview__probe');
    const g = geo.current;
    const pr = probe?.getBoundingClientRect();
    const row = pr?.height || ROW0, ch = pr ? pr.width / 10 || CH0 : CH0;
    const text = b.querySelector<HTMLElement>('.sg-logview__line > .sg-logview__text');
    const tw = text ? (wrap ? text.getBoundingClientRect().width : b.clientWidth - (text.getBoundingClientRect().left - b.getBoundingClientRect().left)) : b.clientWidth;
    const avail = Math.max(1, Math.floor((tw + 0.5) / ch));
    const font = getComputedStyle(text ?? probe ?? el).fontFamily;   /* another font may write digits as wide and other text not */
    const changed = Math.abs(row - g.row) > 0.1 || Math.abs(ch - g.ch) > 0.01 || (wrap && avail !== g.avail) || font !== g.font;
    g.font = font; g.row = row; g.ch = ch; g.avail = avail; g.w = el.clientWidth; g.h = el.clientHeight;
    return changed;
  };

  /* ---- the sideways extent (not wrapped): the widest retained line's columns, or wider where a mounted row measured
     wider (a fallback glyph). It grows at once and shrinks only at the next idle frame after its widest line is
     dropped, so the view is not moved under a reader */
  const [grown, setGrown] = useState({ w: 0, at: 0, text: '' });
  /* the drawn width of each line's text measured so far, by line number, with the text it was measured for */
  const textWidth = useRef(new Map<number, { text: string; w: number }>());
  /* the loaded web fonts among those the log is written in (its computed font-family, name by name), and those that
     were there when it was hidden */
  const facesNow = () => {
    const names = (geo.current.font.match(/\s*(?:"[^"]*"|'[^']*'|[^,]+)/g) ?? []).map(bareFamily), found: FontFace[] = [];
    (document as Document & { fonts?: FontFaceSet }).fonts?.forEach?.((f) => { if (f.status === 'loaded' && names.includes(bareFamily(f.family))) found.push(f); });
    return found;
  };
  const hadFaces = useRef<FontFace[] | null>(null);
  /* other glyphs (a font arrived, or its size changed): every width is measured again */
  const remeasure = () => { textWidth.current.clear(); setGrown((g) => (g.w ? { w: 0, at: 0, text: '' } : g)); };
  /* while its widest line is there, with the text it was measured for */
  const grownHolds = grown.at >= first && grown.at <= last && lines[grown.at - first] === grown.text;
  const want = Math.max(ix.maxCols * geo.current.ch, grownHolds ? grown.w : 0);
  const [extent, setExtent] = useState(0);
  useEffect(() => {
    if (wrap) return;
    if (want > extent + 0.5) { setExtent(want); return; }
    if (want < extent - 0.5) {
      const ric = (globalThis as { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback;
      const cic = (globalThis as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
      const id = ric ? ric(() => setExtent(want)) : requestAnimationFrame(() => setExtent(want));
      return () => (ric && cic ? cic(id) : cancelAnimationFrame(id));
    }
  }, [want, extent, wrap]);
  const width = Math.max(extent, want);

  /* ---- install: measured, then the spacers and the position together, before the first paint after hydration */
  const opening = useRef(true);
  useIsoLayoutEffect(() => {
    measure();
    setInstalled(true);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- the listeners: the committed render's */
  const h = useRef<Listeners>({ frame: () => null, resize: () => {}, jump: () => {}, catchUp: () => {}, fonts: () => {} });
  const schedule = useRef<() => void>(() => {});
  const listen = () => {
    /* a change of position: the reader's within a gesture (it then asks to leave or rejoin the end). Any other leaves
       following as it is: following, the view goes back to the end; paused, a change seen as a commit lands (lines
       dropped, rows measured) or a clamp to the end is put back to the anchor, and any other (the browser's Find after
       Show all lines, a screen reader moving its cursor, a focused control scrolled into view) is where the view now
       stands */
    const frame = (fromCommit = false): 'up' | 'down' | null => {
      const el = scroller.current;
      if (!el) return null;
      const top = el.scrollTop, delta = top - lastTop.current;
      /* the content shrank (lines dropped) and the browser pulled the position down to the new end: a clamp, not a move,
         even within a gesture */
      const sh = el.scrollHeight, shrank = sh < lastH.current - 0.5;
      lastH.current = sh;
      let dir: 'up' | 'down' | null = null;
      if (Math.abs(delta) > 0.5 && delta < 0 && shrank && sh - el.clientHeight - top < 1) {
        lastTop.current = top;
        if (tail() && !held()) toEnd(); else putBack();
        return null;
      }
      if (Math.abs(delta) > 0.5) {
        if (!readerMoving()) {
          lastTop.current = top;
          const clamped = el.scrollHeight - el.clientHeight - top < 1 && delta < 0;
          /* every line drawn (Show all lines), a move up is the browser's Find or a screen reader's cursor: the reader's */
          if (!fromCommit && !clamped && !windowed && delta < 0 && toGo() > 1) { request(false); takeAnchor(); setBelow(true); return null; }
          if (tail() && !held()) { toEnd(); return null; }
          if (fromCommit || clamped) { putBack(); return null; }
          setBelow(toGo() > 1);
          takeAnchor();
          if (windowed) setWin(windowFor(false));
          return null;
        }
        gestureAt.current = now();
        lastTop.current = top;
        const dist = toGo();
        if (delta < 0 && dist > 1) { dir = 'up'; holdUntil.current = now() + GESTURE_MS; schedule.current(); request(false); }
        else if (delta > 0 && dist <= END_ZONE) { dir = 'down'; request(true); }
      }
      setBelow(toGo() > 1);
      takeAnchor();
      if (windowed && n) {
        const y = el.scrollTop - baseOf(), vh = el.clientHeight;
        const a = lineAt(Math.max(0, y)), b = lineAt(y + vh);
        if ((a - range.s < SLACK && range.s > first) || (range.e - b < SLACK && range.e < last)) setWin(windowFor(false));
      }
      return dir;
    };
    const resize = (entries: ResizeObserverEntry[]) => {
      const el = scroller.current;
      if (!el) return;
      let rows = false;
      /* the box first: a change that clears the estimates comes before the heights measured with it */
      if (entries.some((e) => e.target === el)) {
        const h0 = geo.current.h;
        if (measure()) { tall.current.clear(); invalidate(first); remeasure(); rows = true; }
        if (Math.abs(geo.current.h - h0) > 0.5) rows = true;
      }
      for (const e of entries) {
        if (e.target === el) continue;
        const t = e.target as HTMLElement, a = Number(t.dataset.line);
        if (!wrap || !Number.isFinite(a) || !t.isConnected) continue;
        const hh = t.getBoundingClientRect().height;
        if (Math.abs((tall.current.get(a) ?? -1) - hh) > 0.25) { tall.current.set(a, hh); invalidate(a); rows = true; }
      }
      if (rows) {
        if (tail() && !held()) toEnd(); else putBack();
        if (windowed) setWin(windowFor(false));
        bump();
      }
    };
    const jump = () => {
      const el = scroller.current;
      if (!el) return;
      if (holdsFocus(jumpRef.current)) el.focus({ preventScroll: true });
      holdUntil.current = 0; dragging.current = false; gestureAt.current = -Infinity;
      request(true, true);
      /* the end's window and the end, once, even if a parent keeps `follow` false */
      toTail.current = true;
      flushSync(() => { setBelow(false); bump(); });
      toTail.current = false;
      toEnd();
      takeAnchor();
      setWin(windowFor(true));
    };
    /* a hold ended: following, the view catches up with the end */
    const catchUp = () => {
      const el = scroller.current;
      if (el && tail() && !held() && el.scrollHeight - el.clientHeight - el.scrollTop > 1) bump();
    };
    /* a fallback glyph's font changes the widths of lines that hold it, not the probe's */
    const fonts = (e?: Event) => {
      /* a font the log is not written in changes nothing here */
      const moved = measure(), faces = (e as Partial<FontFaceSetLoadEvent> | undefined)?.fontfaces;
      if (!moved && faces?.length) { const mine = facesNow(); if (!faces.some((f) => mine.includes(f))) return; }
      if (moved) { tall.current.clear(); invalidate(first); }
      if (!wrap) remeasure();
      if (moved || !wrap) bump();
    };
    h.current = { frame, resize, jump, catchUp, fonts };
  };

  /* ---- after every commit: the index and the matches committed; following, the end; paused, the anchor put back */
  useIsoLayoutEffect(() => {
    const prevIx = ixRef.current;
    commitIndex(ix);
    ixRef.current = ix;
    let was = ix.since && prevIx?.run === ix.run ? prevIx.drawn : null;
    /* the view went far: walked now, once, rather than all the lines between compared at every batch until then */
    if (was && (range.s - was.e > WALK || was.s - range.e > WALK)) { clearTimeout(walk.current); walkNow(); was = null; }
    ix.drawn = { s: Math.min(range.s, was?.s ?? range.s), e: Math.max(range.e, was?.e ?? range.e) };
    walkLater();
    followRef.current = following;
    if (view && !view.applied && stale) {
      /* lines arrived while a new query settles: the new query, at once, rather than marks of the old one */
      clearTimeout(searchTimer.current);
      runSearch(query);
    } else if (view && !view.applied) {
      const F = found.current, had = countOf(F);
      applyView(F, view, ix);
      /* the active match dropped (or its line rewritten without it): the first one kept, shown and said. The first match
         to arrive after none: chosen, shown and said. A count that only grows or shrinks around the active match is
         shown, not said: said on every batch it would be a stream of messages */
      if (act && (act.abs < first || (act.abs >= view.from && !view.fresh.get(act.abs)?.some((x) => x.s === act.s)))) {
        choose(countOf(F) ? F.by.get(F.L[F.head])![0] : null);
      } else if (!act && !had && countOf(F)) choose(F.by.get(view.freshL[0])![0]);
    }
    if (!installed) return;
    listen();
    const el = scroller.current;
    if (!el) return;
    /* a rewritten line's measured height is no longer its height (drawn again, with the offsets after it); heights of
       dropped lines are let go */
    let rewrote = false;
    if (prevIx && prevIx.run === ix.run && prevIx.last >= first && prevIx.last <= last && prevIx.lines[prevIx.lines.length - 1] !== lines[prevIx.last - first]) {
      if (tall.current.delete(prevIx.last)) { invalidate(prevIx.last); rewrote = true; }
    }
    /* another run (a line rewritten in the middle, another stream): what was measured of a line holds while its text does,
       drawn now or not */
    if (prevIx && prevIx.run !== ix.run) {
      const held = (was: Held, a: number) => was.lines[a - was.first] === lines[a - first];
      /* rewritten in a batch whose walk was put off: the height may be from before it */
      const since = prevIx.since;
      const same = (a: number) => a >= first && a <= last && held(prevIx, a) && (!since || a < since.first || a >= since.last || held(since, a));
      let from = Infinity;
      for (const a of tall.current.keys()) if (!same(a)) { tall.current.delete(a); from = Math.min(from, a); }
      if (from < Infinity) { invalidate(Math.max(first, from)); rewrote = true; }
      for (const [a, t] of textWidth.current) if (t.text !== lines[a - first]) textWidth.current.delete(a);
    }
    /* widths of dropped lines are let go, all of them while nothing is measured (an empty log, lines that wrap) */
    if (wrap || !n) textWidth.current.clear();
    else if (prevIx && (first > prevIx.first || last < prevIx.last)) { for (const a of textWidth.current.keys()) if (a < first || a > last) textWidth.current.delete(a); }
    if (tall.current.size > n + 256) for (const a of tall.current.keys()) if (a < first) tall.current.delete(a);
    if (following) leftAt.current = null;
    else if (leftAt.current === null) leftAt.current = last;
    let changed = rewrote;
    const h0 = geo.current.h;
    if (!opening.current && measure()) { tall.current.clear(); invalidate(first); remeasure(); changed = true; }
    /* the view's height changed (a new maxHeight): the window is made to cover it now, not at the next observation */
    if (!opening.current && Math.abs(geo.current.h - h0) > 0.5) { if (windowed) setWin(windowFor(false)); changed = true; }
    if (opening.current) { opening.current = false; toEnd(); }
    else {
      /* a move not read yet: read first; a move up by the reader is not undone by this pass */
      const moved = Math.abs(el.scrollTop - lastTop.current) > 0.5 ? h.current.frame(true) : null;
      if (revealing.current && el.querySelector(`[data-line="${revealing.current.abs}"]`)) {
        putBack();
        const hit = revealing.current; revealing.current = null;
        showMark(hit);
      } else if (toTail.current || (moved !== 'up' && tail() && !held())) toEnd();
      else putBack();
    }
    takeAnchor();
    lastH.current = el.scrollHeight;
    setBelow(toGo() > 1);
    /* the widest mounted row may measure wider than its columns say (a fallback glyph): the extent grows to it */
    if (!wrap && body.current && n) {
      /* the text's own width (the span stretches to the row), measured once per line and text: a row drawn before with
         the same text is not read again (its text is compared as the string it was drawn from, not read back from the
         page), so a commit measures only the rows it added or changed */
      const T = textWidth.current;
      const box = body.current.querySelector<HTMLElement>(':scope > .sg-logview__rows');
      const skip = box?.firstElementChild?.classList.contains('sg-logview__spacer') ? 1 : 0;
      let w = 0, at = 0, r: Range | null = null;
      for (let a = range.s; a <= range.e; a++) {
        const text = lines[a - first];
        let tw = T.get(a);
        if (!tw || tw.text !== text) {
          /* the row by its place among the rows (after a spacer), else by its number */
          let row = box?.children[skip + a - range.s] as HTMLElement | undefined;
          if (row?.dataset.line !== String(a)) row = body.current.querySelector<HTMLElement>(`.sg-logview__line[data-line="${a}"]`) ?? undefined;
          const t = row?.querySelector<HTMLElement>(':scope > .sg-logview__text');
          if (!t) continue;
          r ??= document.createRange();
          r.selectNodeContents(t);
          tw = { text, w: typeof r.getBoundingClientRect === 'function' ? r.getBoundingClientRect().width : 0 };
          T.set(a, tw);
        }
        if (tw.w > w) { w = tw.w; at = a; }
      }
      if (w > want + 0.5 && (w > grown.w + 0.5 || !grownHolds)) setGrown({ w, at, text: lines[at - first] });
    }
    if (refocus.current) {
      refocus.current = false;
      const a = document.activeElement;
      if ((!jumpRef.current || !jumpRef.current.isConnected) && (!a || a === document.body)) el.focus({ preventScroll: true });
    }
    if (changed) bump();
  });

  /* revealing a hit: its line in the window (the view put there, and the mark shown once its row is drawn), then the
     mark inside the view on both axes (the view's own box, without its scrollbars or the jump button's room); the page
     itself is left where it is */
  const revealing = useRef<Hit | null>(null);
  const showMark = (hit: Hit) => {
    const el = scroller.current;
    if (!el) return;
    const mark = el.querySelector<HTMLElement>(`[data-line="${hit.abs}"] mark[data-active]`) ?? el.querySelector<HTMLElement>(`[data-line="${hit.abs}"]`);
    if (!mark) return;
    const vr = el.getBoundingClientRect(), mr = mark.getBoundingClientRect();
    const top = vr.top + el.clientTop, bottom = top + el.clientHeight - clearance();
    if (mr.top < top + 4 || mr.bottom > bottom - 4) writeTop(el.scrollTop + (mr.top - top) - (bottom - top) / 3);
    const gut = el.querySelector<HTMLElement>('.sg-logview__num')?.getBoundingClientRect().width ?? 0;
    const left = vr.left + el.clientLeft + gut + 8, right = vr.left + el.clientLeft + el.clientWidth - 8;
    if (mr.left < left) el.scrollLeft -= left - mr.left + 16;
    else if (mr.right > right) el.scrollLeft += mr.right - right + 16;
    takeAnchor();
  };
  const revealHit = (hit: Hit) => {
    const el = scroller.current;
    if (!el) return;
    if (el.querySelector(`[data-line="${hit.abs}"]`)) { showMark(hit); return; }
    anchor.current = { a: hit.abs, off: el.clientHeight / 3 };
    revealing.current = hit;
    setWin(windowFor(false));
  };
  useEffect(() => { if (reveal.current && installed) { const hit = reveal.current; reveal.current = null; revealHit(hit); } }, [revealN]);   // eslint-disable-line react-hooks/exhaustive-deps

  const ro = useRef<ResizeObserver | null>(null);
  /* rows observed as they mount (wrapped: their heights) */
  useIsoLayoutEffect(() => {
    const o = ro.current, b = body.current;
    if (!o || !b || !wrap) return;
    for (const row of b.querySelectorAll('.sg-logview__line')) o.observe(row);
  });
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let holdTimer: ReturnType<typeof setTimeout> | undefined;
    /* the catch-up runs when a hold ends */
    schedule.current = () => { clearTimeout(holdTimer); holdTimer = setTimeout(() => h.current.catchUp(), Math.max(0, holdUntil.current - now()) + 20); };
    if (typeof ResizeObserver !== 'undefined') { ro.current = new ResizeObserver((e) => h.current.resize(e)); ro.current.observe(el); }
    if (cut.current) { cut.current = false; schedule.current(); }
    const gesture = () => { gestureAt.current = now(); };
    const hold = () => { gesture(); if (followRef.current) { holdUntil.current = now() + GESTURE_MS; schedule.current(); } };
    const wheel = (e: WheelEvent) => { if (e.ctrlKey) return; if (e.deltaY < 0) hold(); else gesture(); };
    let ty = 0;
    const touchStart = (e: TouchEvent) => { ty = e.touches[0]?.clientY ?? 0; gesture(); };
    const touchMove = (e: TouchEvent) => { const y = e.touches[0]?.clientY ?? ty; if (y - ty > 2) hold(); else gesture(); ty = y; };
    const onKey = (e: KeyboardEvent) => {
      if (e.target !== el) { gesture(); return; }
      if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Home' || (e.key === ' ' && e.shiftKey)) hold();
      else if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') gesture();
      /* End: the last line, at once, and followed (a controlled `follow={false}` is still moved there once) */
      if (e.key === 'End' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); h.current.jump(); }
    };
    /* a pointer held on the scroller (its scrollbar, or a selection carried past the edge) */
    const down = (e: PointerEvent) => { if (el.contains(e.target as Node)) { dragging.current = true; gesture(); } };
    const up = () => { if (dragging.current) { dragging.current = false; gesture(); schedule.current(); } };
    const onScroll = () => { h.current.frame(); };
    /* a control inside taking the focus is scrolled into view by the browser: that move is the reader's */
    const onFocusIn = () => gesture();
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    const onFonts = (e?: Event) => h.current.fonts(e);
    /* fonts that arrived while the log was hidden (Activity, Suspense), with nothing listening */
    const had = hadFaces.current, has = had && facesNow();
    if (had && has && (had.length !== has.length || has.some((f) => !had.includes(f)))) onFonts();
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('wheel', wheel, { passive: true });
    el.addEventListener('touchstart', touchStart, { passive: true });
    el.addEventListener('touchmove', touchMove, { passive: true });
    el.addEventListener('keydown', onKey);
    el.addEventListener('pointerdown', down);
    el.addEventListener('focusin', onFocusIn);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    fonts?.addEventListener?.('loadingdone', onFonts);
    return () => {
      el.removeEventListener('scroll', onScroll); el.removeEventListener('wheel', wheel);
      el.removeEventListener('touchstart', touchStart); el.removeEventListener('touchmove', touchMove);
      el.removeEventListener('keydown', onKey); el.removeEventListener('pointerdown', down); el.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      fonts?.removeEventListener?.('loadingdone', onFonts);
      hadFaces.current = facesNow();
      clearTimeout(holdTimer);
      /* hidden (Activity, Suspense) with the pointer down: its release is not heard here, so the hold ends now */
      cut.current = dragging.current || now() < holdUntil.current;
      dragging.current = false; holdUntil.current = 0; gestureAt.current = -Infinity;
      ro.current?.disconnect(); ro.current = null;
    };
  }, []);
  /* wrap or the gutter changed: the estimates start again, the anchor kept */
  useIsoLayoutEffect(() => {
    if (!installed) return;
    measure(); tall.current.clear(); invalidate(first);
    bump();
  }, [wrap, lineNumbers]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- Ctrl/Cmd+F inside the log opens its search (not in the field offered to copy by hand) */
  const onRootKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    /* every line drawn (Show all lines): the browser's Find, which that mode is for */
    if (e.defaultPrevented || !searchable || all) return;
    if ((e.key === 'f' || e.key === 'F') && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      if ((e.target as Element).closest?.('.sg-logview__manual')) return;
      e.preventDefault();
      if (searchOpen) { fieldRef.current?.focus(); fieldRef.current?.select(); } else openSearch();
    }
  };

  /* ---- drawing */
  const digits = String(Math.max(1, last)).length;
  const topPad = windowed && installed ? topOf(range.s) : 0;
  const bottomPad = windowed && installed && n ? Math.max(0, totalH() - topOf(range.e + 1)) : 0;
  const rows: ReactNode[] = [];
  for (let a = range.s; a <= range.e && n; a++) {
    rows.push(<Row key={a} abs={a} text={lines[a - first]} hits={hitsOf(a)} active={act && act.abs === a ? act.s : -1} numbered={lineNumbers && wrap} />);
  }
  const title = label ?? labels.log ?? words.log;
  const name = ariaLabelledby || ariaLabel ? { 'aria-labelledby': ariaLabelledby, 'aria-label': ariaLabel } : { 'aria-labelledby': titleId };
  const countText = since > 0 ? (labels.newLines ?? words.newLines)(since, fmt(since)) : '';
  const q = found.current.q;
  const place = shownPlace(act);
  return (
    <div ref={ref} className={cx('sg-logview', className)} data-wrap={wrap || undefined} data-jump={shown || undefined}
      style={style} onKeyDown={onRootKey} {...rest}>
      <div className="sg-logview__head">
        <div id={titleId} className="sg-logview__title" lang={label === undefined ? word('log') : undefined}>{title}</div>
        <div className="sg-logview__actions">
          {searchable && (
            <IconButton ref={searchBtn} size="sm" className="sg-logview__button" label={labels.search ?? words.search} lang={word('search')} icon={<SearchIcon />}
              aria-expanded={searchOpen} onClick={() => (searchOpen ? closeSearch() : openSearch())} />
          )}
          {showWrapToggle && (
            <IconButton size="sm" className="sg-logview__button" label={labels.wrap ?? words.wrap} lang={word('wrap')} icon={<WrapGlyph />} aria-pressed={wrap} onClick={() => setWrap(!wrap)} />
          )}
          {canCopy && (
            <IconButton ref={copyBtn} size="sm" className="sg-logview__button" label={labels.copy ?? words.copy} lang={word('copy')} icon={<CopyGlyph done={Boolean(state?.ok)} />}
              onClick={(e) => { pressedFrom.current = focusIn(e.currentTarget); copy('log', lines.join('\n')); }} />
          )}
        </div>
      </div>
      {searchOpen && (
        <div ref={searchRow} className="sg-logview__search" onKeyDown={onSearchKey}>
          {/* (neither the field, whose text is the reader's, nor the landmark around it is marked: words that are name both) */}
          {word('search') && <span id={`${titleId}-find`} lang={word('search')} hidden>{words.search}</span>}
          <SearchField ref={fieldRef} className="sg-logview__field" label={labels.search ?? words.search} aria-labelledby={word('search') && `${titleId}-find`} placeholder={labels.search ?? words.search}
            value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onFieldKey} />
          <span className="sg-logview__count" aria-hidden="true" lang={q && !shownCount ? word('noMatches') : undefined}>{q && (shownCount ? `${fmt(place)} / ${fmt(shownCount)}` : labels.noMatches ?? words.noMatches)}</span>
          <IconButton size="sm" className="sg-logview__button" label={labels.previous ?? words.previous} lang={word('previous')} icon={<ChevronDownIcon className="sg-logview__up" />}
            aria-disabled={shownCount ? undefined : true} onClick={() => step(-1)} />
          <IconButton size="sm" className="sg-logview__button" label={labels.next ?? words.next} lang={word('next')} icon={<ChevronDownIcon />}
            aria-disabled={shownCount ? undefined : true} onClick={() => step(1)} />
          <IconButton size="sm" className="sg-logview__button" label={labels.closeSearch ?? words.closeSearch} lang={word('closeSearch')} icon={<CloseIcon />} onClick={() => closeSearch()} />
        </div>
      )}
      {manual}
      <div ref={scroller} className="sg-logview__scroll" role="region" tabIndex={0} dir="ltr" {...name} style={capStyle(maxHeight)}>
        {windowed && installed && (
          <div className="sg-logview__all">
            <Button variant="plain" size="sm" onClick={(e) => { const had = isFocused(e.currentTarget); setAll(true); if (had) scroller.current?.focus({ preventScroll: true }); }} lang={word('showAll')}>{labels.showAll ?? words.showAll}</Button>
          </div>
        )}
        <div ref={body} className={cx('sg-logview__lines', lineNumbers && 'sg-logview__lines--numbered')}
          style={{ '--_digits': digits, minWidth: !wrap && installed ? `calc(${Math.ceil(width)}px + var(--_gutter-w, 0px) + 24px)` : undefined } as CSSProperties}>
          <span className="sg-logview__probe" aria-hidden="true">0000000000</span>
          {lineNumbers && !wrap && n > 0 && <Gutter s={range.s} e={range.e} top={topPad} bottom={bottomPad} />}
          <div className="sg-logview__rows">
            {topPad > 0 && <div className="sg-logview__spacer" aria-hidden="true" style={{ height: topPad }} />}
            {rows}
            {bottomPad > 0 && <div className="sg-logview__spacer" aria-hidden="true" style={{ height: bottomPad }} />}
          </div>
          {shown && <div ref={room} className="sg-logview__room" aria-hidden="true" />}
        </div>
      </div>
      {shown && (
        <div className="sg-logview__jump">
          <Button ref={jumpRef} variant="glass" size="sm" className="sg-logview__jump-button" startIcon={<ChevronDownIcon />} onClick={() => h.current.jump()}>
            {word('jumpToEnd') ? <span lang={word('jumpToEnd')}>{words.jumpToEnd}</span> : labels.jumpToEnd ?? words.jumpToEnd}{countText && <>{' '}<span aria-hidden="true">·</span>{' '}<span className="sg-logview__new" lang={word('newLines')}>{countText}</span></>}
          </Button>
        </div>
      )}
      <div role="status" aria-atomic="true" className="sg-visually-hidden" lang={said.lang}>{said.text}</div>
      <CopyStatus state={state} done={labels.copied ?? words.copied} failed={labels.copyFailed ?? words.copyFailed} lang={word(state?.ok ? 'copied' : 'copyFailed')} />
    </div>
  );
});

/* lines that run on to the next: CodeBlock's glyph */
const WrapGlyph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M4 6.5h16M4 12h13a3 3 0 0 1 0 6h-4M15 15.5l-2.5 2.5 2.5 2.5M4 17.5h5" />
  </svg>
);
