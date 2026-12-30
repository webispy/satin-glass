/* MessageList (#12): a conversation's messages in a scroller that follows new ones. The scroller is a focusable,
   named region holding an ordered list, one item per message the app renders. While the reader is at the end it
   stays there as messages arrive and answers grow; when the reader moves the list up (wheel, touch, keys, the
   scrollbar) it stays where they put it, and "Jump to latest" (with a count of messages since) brings it back. Earlier
   messages load when the reader comes near the top, or from a button, without the view moving. Long histories mount
   only a window of rows around the view (heights measured as they are drawn); "Show all loaded messages" renders every
   one, for a screen reader's browse cursor, find in page and print. Nothing is announced as messages arrive:
   announcements belong to the conversation (StreamStatus) and the app. One part owns the scroll position: the browser's
   own scroll anchoring is off, and the list keeps the messages in view where they were whatever changes above them.

   What a render computes stays in that render: the keys, the window and the words are derived from the props, and the
   handlers on the page (scroll, resize, keys) read only what a commit has published, so a render React sets aside (a
   transition, a suspended row) never reaches them. */
import {
  Component, forwardRef, memo, useCallback, useEffect, useMemo, useRef, useState,
  type ForwardedRef, type HTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type ReactElement, type ReactNode, type RefAttributes,
} from 'react';
import { flushSync } from 'react-dom';
import { easing, timing, holdsFocus, isFocused, activeIn, focusables } from '@satin-glass/core';
import { cx, useIsoLayoutEffect, WIDGETS } from './utils';
import { Button } from './button';
import { Spinner } from './spinner';
import { ErrorIcon } from './icons';
import { useLocaleOf, useMessages } from './messages';
import { anchorsPanelIn } from './overlay-hooks';
import { play } from './waapi';

type ItemKey = string | number;

type MessageListWords = {
  conversation?: string; jumpToLatest?: string; newMessages?: (count: number, formatted: string) => string;
  loadOlder?: string; loadingOlder?: string; loadOlderFailed?: string; showAll?: string; today?: string; yesterday?: string;
};

export type MessageListProps<T> = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** the messages, oldest first (the list renders them; the app keeps them) */
  items: readonly T[];
  /** each message's key: unique in the conversation and the same for a message while it streams, is edited, or has
      earlier ones loaded before it (a message's id); read when `items` changes */
  itemKey: (item: T) => string | number;
  /** draws one message (a `Message`, usually); called again only when that item or this function changes, so keep
      it stable (`useCallback`) and give a changed message a new object */
  renderItem: (item: T) => ReactNode;
  /** whether the list stays at the latest message as messages arrive and grow (controlled; see `defaultFollow`): the
      reader moving the list up asks for false, moving it back to the end, End or Jump to latest asks for true, each
      through `onFollowChange` */
  follow?: boolean;
  /** whether it follows at first, when `follow` is not set (default true); it opens at the latest message either way */
  defaultFollow?: boolean;
  /** called with the new value when the reader leaves the end or comes back to it (once per change of mind) */
  onFollowChange?: (follow: boolean) => void;
  /** there are earlier messages to load: with `onLoadOlder`, a "Load earlier messages" button above the messages, and
      loading as the reader scrolls up near the top */
  hasOlder?: boolean;
  /** loads earlier messages and puts them at the start of `items`: return a promise (the button says it is loading
      until it settles, and says so if it rejects; pressing it again retries), or set `loadingOlder` while it loads.
      Never called again while one is loading */
  onLoadOlder?: () => void | Promise<unknown>;
  /** earlier messages are loading (when `onLoadOlder` does not return a promise) */
  loadingOlder?: boolean;
  /** when a message was sent (a Date or epoch milliseconds): with it, the first message of each day has the day's date
      above it ("Today" and "Yesterday" once in the browser); an item without one breaks the day's run */
  dateOf?: (item: T) => Date | number | null | undefined;
  /** the IANA time zone days are counted in, the same on the server and in the browser (default 'UTC'; an app that
      knows the reader's zone passes it, e.g. "Asia/Seoul") */
  timeZone?: string;
  /** mount only the messages around the view (default: when there are more than 50); false renders every message. The
      browser's Find, printing and a screen reader's browse mode reach only the mounted ones, until the reader presses
      "Show all loaded messages" */
  virtualize?: boolean;
  /** words of its own, over the locale's: the scroller's name (an `aria-labelledby` or `aria-label` wins), the jump
      button and its count, the earlier-messages button, its loading text and failure, Show all, and Today / Yesterday */
  labels?: MessageListWords;
  /** the locale of the built-in words, the dates and the count's digits (default: the theme's, else 'en-US') */
  locale?: string;
};

/* all rows up to this many; a window above */
const ALL_UP_TO = 50;
/* the rows the server writes, and the first client render, when windowed: the latest ones */
const FIRST_SLICE = 30;
/* a row not yet drawn is counted this tall until the first rows drawn are measured, then their mean, kept from then on:
   a new estimate reprices every row not yet drawn (10 000 rows at 13 px more is 130 000 px), so neither a long answer
   streaming nor more rows drawn may change it */
const EST0 = 96;
/* Tab mounts the messages ahead of the focus this many at a time, up to TAB_REACH; with nothing to take the focus
   in that reach, the furthest message takes it */
const TAB_STEP = 10, TAB_REACH = 50;
/* the most rows a window holds, and the most kept outside it (focus, open menus, Tab's search, a row put back): however
   wrong an estimate (a tall message not yet measured), a commit never draws more. Where more rows than a third of that
   fit in a view (short messages in a tall one), the window holds three views of them, a row counted at least MIN_ROW
   tall (its own padding) however short its estimate (#165) */
const MAX_ROWS = 60, MAX_PINS = 60, MIN_ROW = 16;
/* moving down into this distance of the end follows again */
const END_ZONE = 24;
/* after a wheel, a touch or a key that may scroll up, the list holds its own writes this long, so the move can show
   (WebKit starts a key's smooth scroll up to about 200 ms after the key); the reader moving the list holds them again
   (moving down, towards the end, only briefly); input that does not move the list holds them at most HOLD_CAP */
const GESTURE_MS = 400, DOWN_MS = 120, HOLD_CAP = 600;

/* ---- days, in a time zone, the same on the server and in the browser */
const fmts = new Map<string, Intl.DateTimeFormat>();
const fmt = (key: string, make: () => Intl.DateTimeFormat) => { let f = fmts.get(key); if (!f) fmts.set(key, (f = make())); return f; };
const wallFmt = (tz: string) => fmt(`w|${tz}`, () => new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }));
/* a zone Intl does not know is UTC (a typo must not take the list down) */
const zoneOf = (tz: string) => { try { wallFmt(tz); return tz; } catch { return 'UTC'; } };
const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const civil = (t: number, tz: string) => {
  const p: Record<string, number> = {};
  for (const x of wallFmt(tz).formatToParts(t)) if (x.type === 'year' || x.type === 'month' || x.type === 'day') p[x.type] = Number(x.value);
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`;
};
/* the civil day as YYYY-MM-DD, cached by the exact instant (zones have started days at any minute in their history,
   so instants near each other can fall on two days; a cache by span would make one answer depend on the other) */
const days = new Map<string, Map<number, string>>();
function dayOf(t: number, tz: string): string {
  let m = days.get(tz);
  if (!m) days.set(tz, (m = new Map()));
  let k = m.get(t);
  if (k === undefined) {
    k = civil(t, tz);
    if (m.size > 50000) m.clear();
    m.set(t, k);
  }
  return k;
}
/* the day before, by the calendar (a day is not always 24 hours) */
const dayBefore = (k: string) => {
  const [y, m, d] = k.split('-').map(Number), t = new Date(0);
  t.setUTCFullYear(y, m - 1, d - 1);
  return `${pad(t.getUTCFullYear(), 4)}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};
const wallTime = (t: number, tz: string) => {
  const p: Record<string, number> = {};
  for (const x of wallFmt(tz).formatToParts(t)) if (x.type === 'hour' || x.type === 'minute' || x.type === 'second') p[x.type] = Number(x.value);
  return { h: p.hour % 24, mi: p.minute, s: p.second };
};
/* the first instant whose civil date in the zone is not today's: found, not computed from the wall clock (a day that
   loses or gains an hour ends earlier or later than its clock says). The date need not change only once (a clock set
   back across midnight returns to the same date a minute later), so it is walked a minute at a time from three hours
   before the wall clock's midnight, then found to the millisecond inside the minute */
function nextDay(now: number, tz: string): number {
  const today = civil(now, tz), w = wallTime(now, tz);
  const guess = now + ((23 - w.h) * 3600 + (59 - w.mi) * 60 + (60 - w.s)) * 1000 - (now % 1000);
  let t = Math.max(now + 1, guess - 3 * 3600000);
  const until = now + 50 * 3600000;
  while (t < until && civil(t, tz) === today) t += 60000;
  let lo = Math.max(now, t - 60000), hi = t;
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (civil(mid, tz) === today) lo = mid; else hi = mid; }
  return hi;
}
const timeOf = (v: Date | number | null | undefined): number | null => {
  const t = v instanceof Date ? v.getTime() : typeof v === 'number' ? v : NaN;
  return Number.isFinite(t) && Math.abs(t) <= 8.64e15 ? t : null;   /* within Date's range, or undated */
};

/* a row's content: drawn again only for a new item or a new renderer */
const Content = /* @__PURE__ */ memo(function Content({ item, render }: { item: unknown; render: (item: unknown) => ReactNode }) {
  return <div className="sg-messagelist__item">{render(item)}</div>;
});

type RowProps = {
  k: ItemKey; item: unknown; render: (item: unknown) => ReactNode;
  day?: string; dayText?: string; pos?: number; size?: number;
  reg: (k: ItemKey, el: HTMLLIElement | null, was: HTMLLIElement | null) => void;
};
const Row = /* @__PURE__ */ memo(function Row({ k, item, render, day, dayText, pos, size, reg }: RowProps) {
  const el = useRef<HTMLLIElement | null>(null);
  const ref = useCallback((node: HTMLLIElement | null) => { reg(k, node, el.current); el.current = node; }, [k, reg]);
  return (
    <li ref={ref} className="sg-messagelist__row" aria-posinset={pos} aria-setsize={size}>
      {day && <time className="sg-messagelist__day" dateTime={day}>{dayText}</time>}
      <Content item={item} render={render} />
    </li>
  );
});

/* a down arrow (decorative; it still points down right to left) */
const DownGlyph = () => (
  <svg className="sg-messagelist__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M12 5v14M6 13l6 6 6-6" />
  </svg>
);

/* paging (MessageList's `page`): what types or edits, widgets with keys of their own, and controls Space presses */
const EDITS = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
/* not links: Enter follows a link, and Space on one pages, as it does in the browser */
const PRESSED = 'button, summary, [role="button"], [role="checkbox"], [role="switch"], [role="radio"], [role="tab"], [role="menuitem"], [role="option"]';
/* reduced motion: the nearest theme boundary's setting, else the system's */
const reducesMotion = (el: Element) => {
  const v = el.closest('[data-sg-reduce-motion]')?.getAttribute('data-sg-reduce-motion');
  if (v === 'true') return true;
  if (v === 'false') return false;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
};

/* the first i in [0, n) whose row ends after y (o: cumulative tops, n + 1 long) */
const rowAt = (o: Float64Array, n: number, y: number) => {
  let lo = 0, hi = n - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (o[mid + 1] > y) hi = mid; else lo = mid + 1; }
  return Math.max(0, lo);
};

/* a ref for a button that may go while it holds the focus: read as it is detached, still in the document */
const watchFocus = (lost: { current: boolean }) => {
  let node: HTMLElement | null = null;
  return (el: HTMLElement | null) => {
    if (el) { node = el; return; }
    if (node && isFocused(node)) lost.current = true;
    node = null;
  };
};

/* how much larger the page draws an element than its own pixels (a scaled ancestor): what is read off the page is brought
   back to those before it meets scrollTop, clientHeight or a height the observer reports. offsetHeight is rounded, and
   its rounding is no scale: the exact height is the style's */
const scaleOf = (el: HTMLElement, r = el.getBoundingClientRect()) => {
  const own = el.offsetHeight;
  if (!own || !(r.height > 0) || Math.abs(r.height - own) < 0.01) return 1;
  const cs = getComputedStyle(el), exact = cs.boxSizing === 'border-box' ? parseFloat(cs.height) : NaN;
  if (!(Math.abs(exact - own) < 1)) return Math.abs(r.height - own) < 1 ? 1 : r.height / own;
  const k = r.height / exact;
  return Math.abs(k - 1) < 0.0005 ? 1 : k;
};

/* keys and positions. Models with the same keys share their measured offsets (a cache of the heights), so a token
   streamed into the last message costs no pass over the keys */
type Geom = { hs: Float64Array; o: Float64Array; from: number };
type Model = { items: readonly unknown[]; keys: ItemKey[]; index: Map<ItemKey, number>; g: Geom };
function derive(list: readonly unknown[], prev: Model | null, fn: (item: unknown) => ItemKey, heights: Map<ItemKey, number>): Model {
  if (prev && prev.items === list) return prev;
  if (prev && prev.items.length === list.length) {
    let i = 0;
    for (; i < list.length; i++) if (list[i] !== prev.items[i] && fn(list[i]) !== prev.keys[i]) break;
    if (i === list.length) return { items: list, keys: prev.keys, index: prev.index, g: prev.g };
  }
  const keys = list.map(fn), index = new Map<ItemKey, number>(), hs = new Float64Array(keys.length);
  keys.forEach((k, i) => { index.set(k, i); hs[i] = heights.get(k) ?? NaN; });
  return { items: list, keys, index, g: { hs, o: new Float64Array(keys.length + 1), from: 0 } };
}
/* cumulative tops (n + 1): measured heights, the estimate for the rest; brought up to date from the first change */
const offsetsOf = (m: Model, est: number) => {
  const { hs, o } = m.g;
  for (let i = m.g.from; i < hs.length; i++) o[i + 1] = o[i] + (Number.isNaN(hs[i]) ? est : hs[i]);
  m.g.from = hs.length;
  return o;
};

/* where the messages in view were before a commit, read before React changes the page and put back after it (a
   class, for getSnapshotBeforeUpdate); also where a commit publishes what it drew to the page's handlers */
type Kept = { k: ItemKey; at: number; row?: boolean }[];
/* a row as it stood, in the scroller's content: its top and bottom, and its message's top */
type Spot = { k: ItemKey; top: number; bottom: number; c: number };
class Keeper extends Component<{ take: () => Kept; put: (kept: Kept | null) => void }> {
  getSnapshotBeforeUpdate() { return this.props.take(); }
  componentDidMount() { this.props.put(null); }
  componentDidUpdate(_p: unknown, _s: unknown, kept: Kept) { this.props.put(kept); }
  render() { return null; }
}

/* the window, by its first and last keys in the keys it was made for */
type Win = { sk: ItemKey; ek: ItemKey; keys: ItemKey[]; pins: ItemKey[]; v: number };
type Range = { start: number; end: number; pins: number[] };

/** A conversation's messages in a scroller that follows new ones: it stays at the latest message as messages arrive,
    stays put once the reader scrolls up (with Jump to latest and a count of messages since), loads earlier messages
    near the top without the view moving, labels each day, and mounts only the messages around the view in a long
    history. Give it a bounded height (a height, or a flex child with `min-block-size: 0`); `key` it by conversation
    so switching conversations starts afresh. Something floating over its bottom (a ComposerDock sets this) is kept
    clear with the CSS variable `--sg-messagelist-end-inset`: room at the end, under the last message, followed as it
    changes. In a frame with rounded corners that the list meets (`overflow: hidden`), set their radius as the CSS
    variable `--sg-messagelist-frame-radius` on the frame: the list then keeps off those corners (3/8 of that radius
    from the sides, 1/4 from the top and bottom, as its margin), so they never cut its scrollbar, and its messages
    stay where they were. Let it fill the frame as a flex or grid child (a height of 100% and the margin run past the
    frame), put layout margins on the frame, and give a list inside it that meets no corner `0px`. */
export const MessageList = /* @__PURE__ */ forwardRef(function MessageList<T>({
  items, itemKey, renderItem, follow: followProp, defaultFollow = true, onFollowChange, hasOlder = false, onLoadOlder,
  loadingOlder = false, dateOf, timeZone = 'UTC', virtualize, labels = {}, locale, className, style,
  'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledby, onFocus, onBlur, onKeyDown, ...rest
}: MessageListProps<T>, ref: ForwardedRef<HTMLElement>) {
  const loc = useLocaleOf(locale);
  const words = useMessages(loc).messageList;
  const tz = useMemo(() => zoneOf(timeZone), [timeZone]);
  const n = items.length;

  /* ---- following: the reader's intent, not the distance to the end. Uncontrolled, the list's own value changes at
     the reader's move; controlled, the committed option decides, and a request the owner declines changes nothing */
  const controlled = followProp !== undefined;
  const [inner, setInner] = useState(defaultFollow);
  const following = controlled ? followProp : inner;
  const followRef = useRef(following);
  const controlledRef = useRef(controlled);
  /* the owner's callback as committed (a render React sets aside never receives a request) */
  const onChangeRef = useRef(onFollowChange);
  /* a request is made once: not again while the owner has not answered it */
  const asked = useRef<boolean | null>(null);
  useEffect(() => { asked.current = null; }, [following]);

  /* ---- measurements, kept across renders (the page's, not a render's) */
  const heights = useRef(new Map<ItemKey, number>());
  /* each message's top in its row, from the row's top, as the observer last reported the row */
  const offs = useRef(new Map<ItemKey, number>());
  const est = useRef({ h: EST0, set: false });
  const geo = useRef({ top: 0, h: 0, w: 0, base: 0, max: 0 });
  /* bumped when the offsets of rows out of view change (estimates, forgotten heights): the spacers are drawn again */
  const gver = useRef(0);
  const committed = useRef<{ model: Model | null; windowed: boolean; range: Range; order: ItemKey[]; clear: number }>({ model: null, windowed: false, range: { start: 0, end: 0, pins: [] }, order: [], clear: 0 });
  const keyFn = useRef(itemKey); keyFn.current = itemKey;
  const model = useMemo(() => derive(items, committed.current.model, keyFn.current as (item: unknown) => ItemKey, heights.current), [items]);
  const { keys, index } = model;

  /* ---- what is mounted */
  const [all, setAll] = useState(false);
  const windowed = (virtualize ?? n > ALL_UP_TO) && !all;
  const [win, setWin] = useState<Win | null>(null);
  const [wasWindowed, setWasWindowed] = useState(windowed);
  if (wasWindowed !== windowed) { setWasWindowed(windowed); setWin(null); }
  /* false on the server and while hydrating: the latest rows with no spacer above them, as the server wrote them */
  const [installed, setInstalled] = useState(false);
  const scroller = useRef<HTMLElement | null>(null), list = useRef<HTMLOListElement | null>(null);
  const rowEl = useRef(new Map<ItemKey, HTMLLIElement>());
  const keyOfEl = useRef(new WeakMap<Element, ItemKey>());
  const focused = useRef<ItemKey | null>(null);
  /* where each row drawn stood as the layout was last settled (a commit put right, or the observer's report answered),
     in the scroller's content: its top, its bottom and its message's top. The reader moves the layout they last saw,
     so the rows they move to are found here; a row that stands elsewhere now was moved by a change not measured yet (an
     image above it that grew) and is put back (#165) */
  const spots = useRef<Spot[]>([]);
  /* whether rows are drawn above and below the ones recorded */
  const beyond = useRef({ above: false, below: false });
  /* the rows in a view whose top is at t, from the first, as they stood: each message's top from the view's top */
  const placesAt = (t: number, h: number): Kept => {
    const out: Kept = [];
    for (const p of spots.current) {
      if (p.top >= t + h) break;
      if (p.bottom > t + 0.5) out.push({ k: p.k, at: p.c - t });
    }
    return out;
  };
  const pending = useRef<'start' | 'end' | null>('start');
  /* the list's own writes held while the reader moves it (the scrollbar held, or a wheel, a touch or a key, below) */
  const holding = useRef(false);
  const suspendUntil = useRef(0), missed = useRef(false);
  const suspended = () => holding.current || (typeof performance !== 'undefined' && performance.now() < suspendUntil.current);

  /* the rows a view needs: one view's height above and below it, or the end's two views */
  const rangeFor = (m: Model, toEnd: boolean): [number, number] => {
    const len = m.keys.length, g = geo.current;
    if (!g.h) return [Math.max(0, len - FIRST_SLICE), len];
    const o = offsetsOf(m, est.current.h);
    const y = (toEnd ? o[len] + g.base - g.h : g.top) - g.base, cap = capAt(o, len, y);
    const s = rowAt(o, len, y - g.h);
    if (toEnd) return [Math.max(s, len - cap), len];
    const e = Math.min(len, Math.max(rowAt(o, len, y + 2 * g.h) + 1, s + 1));
    return bounded(s, e, rowAt(o, len, y), len, cap);
  };
  /* the most rows a window holds with the view's top at y (in the offsets): MAX_ROWS, or three views of the rows the
     offsets put in one view, where more fit (no more than MIN_ROW-tall rows would) */
  const capAt = (o: Float64Array, len: number, y: number) => {
    const h = geo.current.h;
    return Math.max(MAX_ROWS, 3 * Math.min(rowAt(o, len, y + h) - rowAt(o, len, y) + 1, Math.ceil(h / MIN_ROW)));
  };
  /* at most cap rows, around row i (a third before it), i always among them */
  const bounded = (s: number, e: number, i: number, len: number, cap: number): [number, number] => {
    s = Math.max(Math.min(s, i), i - Math.floor(cap / 3));
    e = Math.min(len, Math.max(e, i + 1), s + cap);
    return [s, e];
  };
  /* the rows around a message in view, at its place in the view (a, from the view's top) */
  const rangeAround = (m: Model, i: number, a: number): [number, number] => {
    const len = m.keys.length, g = geo.current, o = offsetsOf(m, est.current.h), top = o[i] - a;
    /* the row itself always, whatever its estimate (a tall row not yet measured, the view far inside it) */
    return bounded(rowAt(o, len, top - g.h), Math.min(len, rowAt(o, len, top + 2 * g.h) + 1), i, len, capAt(o, len, top));
  };
  /* rows kept out of the window: the focused one, those an open menu or popover points at, and (as the window is
     first made) the messages in view */
  const keepers = (first: boolean) => {
    const out = new Set<ItemKey>();
    if (focused.current !== null) out.add(focused.current);
    for (const [k, li] of rowEl.current) if (anchorsPanelIn(li)) out.add(k);
    if (first) for (const a of placesAt(geo.current.top, geo.current.h)) out.add(a.k);
    return out;
  };
  let range: Range = { start: 0, end: n, pins: [] };
  if (windowed) {
    let s: number, e: number;
    /* following (and not held by the reader's move), or the end asked for (at first, Jump to latest, End): the end,
       bounded however many arrived. Away from the end: the window made for
       these keys; for new keys (messages added, removed or moved), the rows around the first message in view that is
       still there, bounded however many arrived around it */
    const survivor = placesAt(geo.current.top, geo.current.h).find((a) => index.has(a.k));
    if (!installed) [s, e] = [Math.max(0, n - FIRST_SLICE), n];
    else if ((following && !suspended()) || pending.current) [s, e] = rangeFor(model, true);
    else if (win && win.keys === keys && index.has(win.sk) && index.has(win.ek)) { s = index.get(win.sk)!; e = Math.max(s + 1, index.get(win.ek)! + 1); }
    else if (survivor) [s, e] = rangeAround(model, index.get(survivor.k)!, survivor.at);
    else [s, e] = rangeFor(model, false);
    const extra = new Set<ItemKey>([...(win?.pins ?? []), ...(installed ? keepers(!win) : [])]);
    const pins = [...extra].map((k) => index.get(k)).filter((i): i is number => i !== undefined && (i < s || i >= e)).slice(0, MAX_PINS).sort((a, b) => a - b);
    range = { start: s, end: e, pins: [...new Set(pins)] };
  }

  /* ---- day labels: the first message of each day, against the item before it in the data (not in the window) */
  const [today, setToday] = useState<string | null>(null);
  /* a locale Intl does not take (a private-use tag) formats as en-US: it must not take the list down */
  const numFmt = useMemo(() => { try { return new Intl.NumberFormat(loc); } catch { return new Intl.NumberFormat('en-US'); } }, [loc]);
  const dayFmt = useMemo(() => { try { return new Intl.DateTimeFormat(loc, { dateStyle: 'long', timeZone: tz }); } catch { return new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: tz }); } }, [loc, tz]);
  const yesterday = today ? dayBefore(today) : null;
  const dayFor = (i: number): [string, string] | null => {
    if (!dateOf) return null;
    const t = timeOf(dateOf(items[i]));
    if (t === null) return null;
    const k = dayOf(t, tz);
    if (i > 0) { const p = timeOf(dateOf(items[i - 1])); if (p !== null && dayOf(p, tz) === k) return null; }
    const text = k === today ? labels.today ?? words.today : k === yesterday ? labels.yesterday ?? words.yesterday : dayFmt.format(t);
    return [k, text];
  };
  useIsoLayoutEffect(() => {
    if (!dateOf) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      const now = Date.now();
      setToday(dayOf(now, tz));
      timer = setTimeout(tick, Math.max(1000, nextDay(now, tz) - now + 50));
    };
    tick();
    const seen = () => { if (document.visibilityState === 'visible') tick(); };
    document.addEventListener('visibilitychange', seen);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', seen); };
  }, [Boolean(dateOf), tz]);

  /* ---- older history: one request at a time, the list's own latch first */
  const canLoad = hasOlder && Boolean(onLoadOlder);
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const latch = useRef(false), alive = useRef(true);
  const loadIn = useRef({ fn: onLoadOlder, can: canLoad, loading: loadingOlder });
  /* starts a request; says whether it did */
  const load = useCallback((): boolean => {
    const { fn, can, loading: held } = loadIn.current;
    if (latch.current || held || !can || !fn) return false;
    latch.current = true; setBusy(true); setFailed(false);
    const done = (ok: boolean) => { if (!alive.current) return; latch.current = false; setBusy(false); if (!ok) setFailed(true); };
    let r: unknown;
    try { r = fn(); } catch { done(false); return true; }
    if (r && typeof (r as Promise<unknown>).then === 'function') (r as Promise<unknown>).then(() => done(true), () => done(false));
    else setTimeout(() => done(true), 0);   /* no promise: `loadingOlder` carries it from here */
    return true;
  }, []);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const loading = busy || loadingOlder;
  /* armed while the reader is away from the top; it fires once as they scroll up near it */
  const armed = useRef(false);

  /* ---- jump to latest: shown while detached with messages below; counts messages added since */
  const [below, setBelow] = useState(false);
  const [count, setCount] = useState(0);
  const shown = installed && !following && below;
  const [clear, setClear] = useState(64);

  /* ---- the page's handlers: they read what the last commit published, never a render's own values */
  const ro = useRef<ResizeObserver | null>(null);
  const h = useRef({
    resize: (_e: ResizeObserverEntry[]) => {}, frame: () => {},
  });
  const observer = () => {
    if (!ro.current && typeof ResizeObserver !== 'undefined') ro.current = new ResizeObserver((e) => h.current.resize(e));
    return ro.current;
  };
  const reg = useCallback((k: ItemKey, el: HTMLLIElement | null, was: HTMLLIElement | null) => {
    if (was && was !== el) {
      if (rowEl.current.get(k) === was) rowEl.current.delete(k);
      ro.current?.unobserve(was);
      /* a message removed with the focus in it: the scroller takes the focus (after the commit, if it fell to the page) */
      if (holdsFocus(was)) lostFocus.current = true;
    }
    if (el) { rowEl.current.set(k, el); keyOfEl.current.set(el, k); observer()?.observe(el); }
  }, []);
  const lastTop = useRef(0), ownMove = useRef(false);
  /* past the end (a fling's bounce, which WebKit on iOS reads as a position past it): the end it comes back to. The
     way back up to there is the bounce, not the reader leaving the end, even where a message has grown under it; a
     move down, a move above that end or the list's own write ends it */
  const bounceTo = useRef<number | null>(null);
  /* the scroller's size as the observer last saw it (sampling reads the height too, so it keeps its own) */
  const seenBox = useRef({ w: 0, h: 0 });
  const raf = useRef(0);
  /* a wheel, a touch or a key that may move the list, and the list moving at the reader's hand (a smooth scroll still
     running): the list holds its own writes until the move shows and ends (or does not: a list that cannot move, a
     nested scroller that takes it, a cancelled wheel), then catches up with what it held */
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), input = useRef({ from: 0, last: -Infinity });
  const holdWrites = (ms = GESTURE_MS, byInput = false) => {
    const now = performance.now(), i = input.current;
    if (!byInput) { i.last = -Infinity; suspendUntil.current = now + ms; }   /* the list moved: a fresh hold */
    else {
      /* input in a run (no pause as long as a hold) with the list still: held at most HOLD_CAP from its start */
      if (now - i.last > GESTURE_MS) i.from = now;
      i.last = now;
      suspendUntil.current = Math.max(suspendUntil.current, Math.min(now + ms, i.from + HOLD_CAP));
    }
    clearTimeout(wait.current);
    const check = () => {
      if (suspended()) { wait.current = setTimeout(check, 60); return; }
      if (missed.current) { missed.current = false; settle(places()); }
    };
    wait.current = setTimeout(check, Math.max(0, suspendUntil.current - now) + 20);
  };
  const following$ = () => followRef.current;
  const clearance = () => committed.current.clear;
  const writeTop = (v: number) => { const el = scroller.current!; el.scrollTop = v; lastTop.current = el.scrollTop; geo.current.top = lastTop.current; bounceTo.current = null; };
  const contentOf = (k: ItemKey) => rowEl.current.get(k)?.lastElementChild as HTMLElement | null | undefined;
  /* the first row drawn, in the page's order, that ends below y on the page (found by halving: every message may be
     drawn; a row with no box, hidden, is passed over) */
  const firstBelow = (y: number) => {
    const order = committed.current.order;
    let lo = 0, hi = order.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      let r: DOMRect | undefined, j = mid;
      for (; j < hi && !r; j++) { const b = rowEl.current.get(order[j])?.getBoundingClientRect(); if (b && b.height > 0) r = b; }
      if (!r) hi = mid;
      else if (r.bottom <= y) lo = j;
      else hi = mid;
    }
    return lo;
  };
  /* the rows drawn from two views above the view to two below it, as the observer last reported them: each row as tall
     as its last report, its message as far down it, the rows laid out from one row outward with the gaps between them
     as they are. That row is the one just put back (or the first in view), where it is (after a commit is put right,
     or the observer's report answered), or, with keep (a move nearing the edge of the rows recorded), the row at the
     view's top as recorded, where it was recorded; out of reach (a change not measured yet moved it far), the places recorded stay. So a change not
     measured yet never becomes the place kept. A row with no box (hidden) has no place */
  const record = (keep = false, pivot?: { k: ItemKey; row?: boolean }) => {
    const el = scroller.current;
    if (!el) { spots.current = []; return; }
    const vr = el.getBoundingClientRect(), vt = vr.top, z = scaleOf(el, vr), h = el.clientHeight, t = el.scrollTop, order = committed.current.order;
    /* a place on the page, from the start of what is scrolled */
    const own = (y: number) => (y - vt) / z + t;
    const first = list.current?.firstElementChild;
    if (first) geo.current.base = own(first.getBoundingClientRect().top);
    let live: Spot[] = [], below = false, above = false;
    const scan = (j: number) => {
      live = []; below = false; above = j > 0;
      for (; j < order.length; j++) {
        const k = order[j], li = rowEl.current.get(k);
        if (!li) continue;
        const r = li.getBoundingClientRect();
        if (!(r.height > 0)) continue;
        if (r.top >= vt + 3 * h * z) { below = true; break; }
        live.push({ k, top: own(r.top), bottom: own(r.bottom), c: own((li.lastElementChild ?? li).getBoundingClientRect().top) });
      }
    };
    const from = firstBelow(vt - 2 * h * z);
    scan(from);
    /* the row put back above the rows scanned (it shrank a long way, not reported yet): from it */
    if (pivot && !live.some((x) => x.k === pivot.k)) { const i = order.indexOf(pivot.k); if (i >= 0 && i < from) scan(i); }
    /* as last reported, where the row has changed since (its height differs from the report): the height, and the
       message's top in the row (a day label added above it moves it down); as it is, where it has not */
    const changed = (x: Spot) => { const v = heights.current.get(x.k); return v !== undefined && Math.abs(v - (x.bottom - x.top)) > 0.5; };
    const tall = (x: Spot) => (changed(x) ? heights.current.get(x.k)! : x.bottom - x.top);
    const off = (x: Spot) => (changed(x) ? offs.current.get(x.k) ?? x.c - x.top : x.c - x.top);
    let p = -1, c = 0;
    const kept = keep ? placesAt(t, h) : [];
    for (const a of kept) { p = live.findIndex((x) => x.k === a.k); if (p >= 0) { c = a.at + t; break; } }
    if (kept.length && p < 0) return;
    if (p < 0 && pivot) p = live.findIndex((x) => x.k === pivot.k);
    if (p < 0) p = live.findIndex((x) => x.bottom > t + 0.5);
    /* a row put back by its own top (a place found by the offsets) keeps its top where it is */
    if (p >= 0 && !kept.length) c = pivot?.row && live[p].k === pivot.k ? live[p].top + off(live[p]) : live[p].c;
    beyond.current = { above, below };
    if (p < 0) { spots.current = live; return; }
    const out: Spot[] = new Array(live.length);
    /* a row as its report says is as reported, its message where it is now too (it may have moved inside it) */
    for (const x of live) if (!changed(x) && heights.current.has(x.k)) offs.current.set(x.k, x.c - x.top);
    const at = (i: number, top: number) => { const x = live[i]; out[i] = { k: x.k, top, bottom: top + tall(x), c: top + off(x) }; };
    at(p, c - off(live[p]));
    for (let i = p + 1; i < live.length; i++) at(i, out[i - 1].bottom + live[i].top - live[i - 1].bottom);
    for (let i = p - 1; i >= 0; i--) at(i, out[i + 1].top - (live[i + 1].top - live[i].bottom) - tall(live[i]));
    spots.current = out;
  };
  /* the messages in the view as it is now, where they stood */
  const places = (): Kept => { const el = scroller.current; return el ? placesAt(el.scrollTop, el.clientHeight) : []; };
  /* back to where the first surviving message in view was (its row's top, for a place found by the offsets); says which */
  type Put = { k: ItemKey; row?: boolean } | undefined;
  const putBack = (from: Kept): Put => {
    const el = scroller.current;
    if (!el) return undefined;
    const vr = el.getBoundingClientRect(), z = scaleOf(el, vr);
    for (const a of from) {
      const c = a.row ? rowEl.current.get(a.k) : contentOf(a.k);
      if (!c || !c.isConnected) continue;
      const d = (c.getBoundingClientRect().top - vr.top) / z - a.at;
      /* to a whole pixel: WebKit keeps the position in whole pixels and drops a fraction it is given */
      if (Math.abs(d) >= 0.5) writeTop(Math.round(el.scrollTop + d));
      return { k: a.k, row: a.row };
    }
    return undefined;
  };
  /* to the end, or the messages in view back in place: after a commit, a resize, or a held write let go; says which
     message was put back */
  const settle = (from: Kept): Put => {
    const el = scroller.current;
    if (!el) return undefined;
    if (pending.current || following$()) {
      /* held by the reader's move: only the write to the end waits; the messages in view are put back now (with the
         window change that moved them, in the same commit) */
      if (suspended()) { missed.current = true; return putBack(from); }
      /* the end not drawn (a write held while messages arrived): drawn first, and gone to as that commit settles */
      const c = committed.current;
      if (c.windowed && c.model && c.range.end < c.model.keys.length) {
        const w = nextWin({ toEnd: true });
        if (w && !sameWin(w, winNow.current)) {
          winNow.current = w;
          if (inCommit.current) setWin(w); else flushSync(() => setWin(w));
          return undefined;
        }
      }
      /* short of the end only: past it (a fling's bounce, read on iOS) the browser takes the list back itself, and a
         write would cut the bounce off at the end; past the end the bounce comes back to (a message grown meanwhile),
         the write waits until the bounce is over */
      if (bounceTo.current !== null && el.scrollTop > bounceTo.current + 0.5) { missed.current = true; return undefined; }
      const max = el.scrollHeight - el.clientHeight;
      if (max - el.scrollTop > 0.5) writeTop(max);
      if (pending.current === 'end') pending.current = null;
      return undefined;
    }
    return putBack(from);
  };
  /* forced: an explicit request (Jump to latest, End) is made again even while one is unanswered */
  const request = (next: boolean, forced = false) => {
    if (asked.current === next && !forced) return;
    if (next === followRef.current) { asked.current = null; return; }
    asked.current = next;
    if (!controlledRef.current) { followRef.current = next; setInner(next); }   /* at once: the next measure must not pull back */
    onChangeRef.current?.(next);
  };
  const schedule = () => { if (!raf.current && typeof requestAnimationFrame !== 'undefined') raf.current = requestAnimationFrame(() => { raf.current = 0; h.current.frame(); }); };
  /* the reader's move since the last look, read before anything else writes the position */
  type Move = { delta: number; top: number; dist: number; zone: number; max: number; back: boolean };
  const measure = (): Move | null => {
    const el = scroller.current;
    if (!el) return null;
    const top = el.scrollTop, vh = el.clientHeight, max = el.scrollHeight - vh;
    /* the list's own jump (Jump to latest, End) may move the page as it commits: not the reader */
    const delta = ownMove.current ? 0 : top - lastTop.current;
    lastTop.current = top; geo.current.top = top; geo.current.h = vh; geo.current.max = max;
    if (top > max + 0.5) bounceTo.current = max;
    else if (bounceTo.current !== null && (delta > 0.5 || top < bounceTo.current - 0.5)) bounceTo.current = null;
    const back = delta < 0 && bounceTo.current !== null;
    /* back at that end: the bounce is over */
    if (bounceTo.current !== null && top <= bounceTo.current + 0.5) bounceTo.current = null;
    if (Math.abs(delta) > 0.5) {
      /* the reader has the view now, and may still be moving it; an end pulled in by content shrinking is not them
         (the browser keeps the position at the end), but the list coming back from past it is: a fling's bounce, which
         WebKit on iOS reads as a position past the end */
      if (!(delta < 0 && Math.abs(top - max) <= 0.5)) { pending.current = null; holdWrites(delta > 0 ? DOWN_MS : GESTURE_MS); }
    }
    /* the distance to the end of the messages (not of the room kept for the jump button); within `zone` of the top,
       earlier messages load: a view's height, or half the scroll range in a short list */
    return { delta, top, dist: max - clearance() - top, zone: Math.min(vh, max / 2), max, back };
  };
  const react = (mv: Move | null) => {
    if (!mv) return;
    const { delta, top, dist, zone, max, back } = mv;
    if (Math.abs(delta) > 0.5) {
      /* a move up and away from the end leaves it (an end pulled in by content shrinking is not a move, nor the way
         back from past the end); a move down into the end zone follows again */
      if (delta < 0 && dist > 1 && !back) request(false);
      else if (delta > 0 && dist <= END_ZONE) request(true);   /* following already: an unanswered request is let go */
      if (delta < 0 && dist > 1 && !back && armed.current && top <= zone) { if (load()) armed.current = false; }
    }
    if (top > zone && max > 0) armed.current = true;
    setBelow(dist > 1);
  };
  const sample = () => react(measure());
  /* a move read as a commit began (no state is set there), acted on once it is done */
  const carried = useRef<Move | null>(null);

  const sameWin = (a: Win | null, b: Win | null) => !!a && !!b && a.sk === b.sk && a.ek === b.ek && a.keys === b.keys && a.v === b.v && a.pins.join('\u0000') === b.pins.join('\u0000');
  const winNow = useRef<Win | null>(null), winDrawn = useRef<Win | null>(null);
  type Place = { toEnd?: boolean; pins?: ItemKey[]; around?: { i: number; at: number } };
  const nextWin = (opts: Place = {}): Win | null => {
    const c = committed.current, m = c.model;
    if (!c.windowed || !m || !m.keys.length) return null;
    /* the end while following, unless the reader's move holds the list's writes (the end is drawn as it is gone to) */
    const toEnd = opts.toEnd ?? (following$() && !suspended());
    const [s, e] = opts.around ? rangeAround(m, opts.around.i, opts.around.at) : rangeFor(m, toEnd);
    const pins = [...new Set([...keepers(false), ...(opts.pins ?? [])])].filter((k) => { const i = m.index.get(k); return i !== undefined && (i < s || i >= e); }).slice(0, MAX_PINS);
    return { sk: m.keys[s], ek: m.keys[e - 1], keys: m.keys, pins, v: gver.current };
  };
  const placeWin = (sync: boolean, opts?: Place) => {
    const w = nextWin(opts);
    /* the same as the window asked for already: nothing to do, unless this caller needs it drawn now and it is still
       only asked for (a render of its own pending), not drawn */
    if (!w || (sameWin(w, winNow.current) && (!sync || sameWin(w, winDrawn.current)))) return;
    winNow.current = w;
    if (sync) flushSync(() => setWin(w)); else setWin(w);
  };

  /* ---- what a commit publishes, and the messages in view put back (Keeper) */
  const rendered: ItemKey[] = [];
  /* the messages in view as a commit begins, where they stood as the layout last settled: the view the reader moved,
     whatever has moved them since without being measured (an image above that grew) put right with the commit's own
     changes */
  const take = (): Kept => {
    const mv = measure();
    if (mv && Math.abs(mv.delta) > 0.5) carried.current = mv;
    const el = scroller.current, m = committed.current.model;
    if (!el) return [];
    const kept = places();
    if (kept.length) return kept;
    /* none stood in the view (a move past the rows drawn, or past the end of the layout last settled: the reader saw a
       layout taller than that): the rows drawn there now, where they are */
    const vr = el.getBoundingClientRect(), vt = vr.top, z = scaleOf(el, vr), vb = vt + el.clientHeight * z, order = committed.current.order, seen: Kept = [];
    for (let j = firstBelow(vt + 0.5); j < order.length; j++) {
      const li = rowEl.current.get(order[j]);
      if (!li) continue;
      const r = li.getBoundingClientRect();
      if (!(r.height > 0)) continue;
      if (r.top >= vb) break;
      seen.push({ k: order[j], at: ((li.lastElementChild ?? li).getBoundingClientRect().top - vt) / z });
    }
    if (seen.length || !m || !m.keys.length || !committed.current.windowed) return seen;
    /* nothing drawn there either (a long scrollbar jump the frame has not followed yet): the row at the position, by
       the offsets, its own top at its place there */
    const o = offsetsOf(m, est.current.h), i = rowAt(o, m.keys.length, el.scrollTop - geo.current.base);
    return [{ k: m.keys[i], at: o[i] + geo.current.base - el.scrollTop, row: true }];
  };
  const inCommit = useRef(false), restore = useRef<Kept | null>(null);
  const put = (before: Kept | null) => {
    inCommit.current = true;
    try { commit(before); } finally { inCommit.current = false; }
  };
  const commit = (before: Kept | null) => {
    committed.current = { model, windowed, range, order: rendered, clear: shown ? clear : 0 };
    loadIn.current = { fn: onLoadOlder, can: canLoad, loading: loadingOlder };
    controlledRef.current = controlled;
    onChangeRef.current = onFollowChange;
    if (controlled) followRef.current = following;
    winNow.current = win; winDrawn.current = win;
    const mv = carried.current;
    carried.current = null;
    if (mv) react(mv);
    let anchor: Put;
    if (before) {
      /* which row is put back: the first message in view as the commit began, at its place there; or a place kept from a
         commit that had to draw its row first */
      const retry = restore.current;
      let from = retry ?? before;
      restore.current = null;
      /* the first of them still there, not drawn (the window was chosen from a place the reader had left): drawn
         first, around it and with it (once: a row still not drawn after that is let go), and put back as that commit
         settles */
      const first = from.find((a) => index.has(a.k));
      if (!retry && windowed && installed && first && !rowEl.current.has(first.k) && (!following$() || suspended()) && !pending.current) {
        const w = nextWin({ around: { i: index.get(first.k)!, at: first.at }, pins: [first.k] });
        if (w) { restore.current = from; winNow.current = w; setWin(w); record(); return; }
      }
      from = from.filter((a) => rowEl.current.has(a.k));
      anchor = settle(from);
    }
    record(false, anchor);
    /* following, the window reaches the end */
    if (windowed && installed && following$() && !suspended() && range.end < n) placeWin(false, { toEnd: true });
  };
  /* the handlers, from this commit */
  useIsoLayoutEffect(() => {
    /* a frame can come before the observer's report of a change, whose correction needs the places as they were: they
       are read again here only as a move nears their edge, and then as reported */
    h.current.frame = () => {
      sample();
      /* a move near the edge of the rows recorded (no commit came with it: every message drawn, or a short list): read
         again, around the row at the view's top, kept where it was recorded */
      const el = scroller.current, sp = spots.current, order = committed.current.order;
      let covered = true;
      if (el && order.length) {
        const t = el.scrollTop, vh = el.clientHeight, a = sp[0], z = sp[sp.length - 1], more = beyond.current;
        if (!a || (more.above && a.top > t - vh) || (more.below && z.bottom < t + 2 * vh)) record(true);
        /* the rows recorded cover the view from its top to its bottom (a jump past them, a scrollbar drag, Home, would
           show a spacer; at the list's ends, its own padding shows: drawn at once there, as before) */
        const b = spots.current[0], y = spots.current[spots.current.length - 1];
        covered = !!b && b.top <= t + 1 && y.bottom >= t + vh - 1;
      }
      /* the reader moving away from the end: the window follows in a render of its own, after this frame (the rows
         drawn reach two views past the view, so a move of a frame's size never meets their edge), so the frame that
         answers the move stays light (drawn in it, a step of the wheel took a whole frame at CPU x4 and dropped one now
         and then, #253). Following, as the list comes to its end, or past the rows drawn (a spacer in view), in this
         frame, as before */
      placeWin((following$() && !suspended()) || !covered);
    };
    h.current.resize = (entries) => {
      const el = scroller.current;
      if (!el) return;
      sample();
      let rows = false, place = false;
      const z = scaleOf(el);
      const first: number[] = [];
      for (const en of entries) {
        const t = en.target;
        if (t === el) {
          const w = en.contentRect.width, vh = el.clientHeight, was = seenBox.current;
          if (was.w && Math.abs(w - was.w) > 0.5) { forgetUnseen(); place = true; }
          if (Math.abs(vh - was.h) > 0.5) place = true;
          seenBox.current = { w, h: vh };
          geo.current.w = w; geo.current.h = vh;
          continue;
        }
        if (t.classList.contains('sg-messagelist__jump-button')) {
          const c = Math.ceil((en.borderBoxSize?.[0]?.blockSize ?? (t as HTMLElement).getBoundingClientRect().height / z) + 24);
          setClear((x) => (x === c ? x : c));
          continue;
        }
        const k = keyOfEl.current.get(t);
        if (k === undefined || rowEl.current.get(k) !== t) continue;
        const hgt = en.borderBoxSize?.[0]?.blockSize ?? (t as HTMLElement).getBoundingClientRect().height / z;
        const was = heights.current.get(k);
        if (was === hgt) continue;
        if (was === undefined) first.push(hgt);
        setHeight(k, hgt);
        offs.current.set(k, (((t.lastElementChild ?? t) as HTMLElement).getBoundingClientRect().top - t.getBoundingClientRect().top) / z);
        rows = true;
      }
      if (!est.current.set && first.length) {
        est.current = { h: first.reduce((a, b) => a + b, 0) / first.length, set: true };
        gver.current++;
        const m = committed.current.model;
        if (m) m.g.from = 0;
        place = true;
      }
      /* at first, the end (once there are messages: a first page that comes late opens at its end too) */
      let anchor: Put;
      if (pending.current === 'start') { if (committed.current.model?.keys.length && !suspended()) { pending.current = null; settle(places()); writeTop(el.scrollHeight - el.clientHeight); } }
      else anchor = settle(places());
      record(false, anchor);
      sample();
      if (rows || place) schedule();
    };
  });

  const setHeight = (k: ItemKey, v: number) => {
    if (Number.isNaN(v)) { heights.current.delete(k); offs.current.delete(k); } else heights.current.set(k, v);
    const m = committed.current.model, i = m?.index.get(k);
    if (m && i !== undefined) { m.g.hs[i] = v; m.g.from = Math.min(m.g.from, i); }
    if (!rowEl.current.has(k)) gver.current++;
  };
  /* a new width, type or language reflows every message: the ones out of view are counted again as they are drawn */
  const forgetUnseen = () => { for (const k of [...heights.current.keys()]) if (!rowEl.current.has(k)) setHeight(k, NaN); gver.current++; };
  useEffect(() => {
    const f = typeof document !== 'undefined' ? document.fonts : undefined;
    if (!f?.addEventListener) return;
    const reflow = () => { forgetUnseen(); schedule(); };
    f.addEventListener('loadingdone', reflow);
    return () => f.removeEventListener('loadingdone', reflow);
  }, []);
  const firstLoc = useRef(loc);
  useEffect(() => { if (firstLoc.current !== loc) { firstLoc.current = loc; forgetUnseen(); schedule(); } }, [loc]);

  /* Tab from a message: the messages ahead are mounted until one has something to take the focus (drawn before the
     browser moves it), so a run of messages without actions never sends the focus out of the list; with none within
     reach, the furthest message mounted takes the focus, and Tab goes on from there */
  /* Page Up / Page Down / Space / Shift+Space, as the browser would page the list, but by the part of the view that can
     be read: the browser sizes its step by the scroll padding, which stops at Jump to latest's edge (so the button is
     not scrolled into view when it takes the focus), and would page text into the room covered by the button and by
     what floats over the list's end (a ComposerDock). The step is that part less an eighth, the browser's own overlap;
     smooth unless motion is reduced (the nearest theme boundary, else the system). Left to the browser: other keys
     (Home, End, arrows), a key a message's own handler took, keys typed into a field or an editor, a widget's own keys
     (a listbox, a slider, a grid), Space on a control it presses, and a scroller inside a message that can still move
     that way */
  /* where a page key's smooth scroll is going, so a key pressed again (or held) before it arrives goes a page on from
     there, not from where the scroll has got to */
  const paging = useRef<{ to: number; until: number } | null>(null);
  const page = (e: ReactKeyboardEvent<HTMLElement>) => {
    const el = scroller.current, t = e.target as HTMLElement;
    if (!el || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;   /* an IME's keys */
    const space = e.key === ' ' || e.key === 'Spacebar';
    if (!(space || ((e.key === 'PageDown' || e.key === 'PageUp') && !e.shiftKey))) return;
    /* only what is inside the list in the page (not a dialog or menu a message opened in a portal, whose events React
       still bubbles here), and not inside a dialog in a message */
    if (!el.contains(t)) return;
    if (t !== el) {
      if (t.isContentEditable || t.closest(EDITS)) return;
      if (t.closest(WIDGETS)) return;
      if (space && t.closest(PRESSED)) return;
      const d = t.closest('dialog, [role="dialog"], [role="alertdialog"]');
      if (d && el.contains(d)) return;
    }
    const down = space ? !e.shiftKey : e.key === 'PageDown';
    for (let x: HTMLElement | null = t; x && x !== el; x = x.parentElement) {
      if (x.scrollHeight <= x.clientHeight + 1) continue;
      const oy = getComputedStyle(x).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && (down ? x.scrollTop < x.scrollHeight - x.clientHeight - 1 : x.scrollTop > 0)) return;
    }
    const cs = getComputedStyle(el), h = el.clientHeight;
    /* the list pages along its block axis only where that is the vertical (as the window does) */
    if (cs.writingMode && !cs.writingMode.startsWith('horizontal')) return;
    /* a scroll padding in px or a percentage of the view; anything else (a calc() left unresolved) stays the browser's */
    const len = (v: string) => (v === '' || v === 'auto' ? 0 : /^-?[\d.]+px$/.test(v) ? parseFloat(v) : /^-?[\d.]+%$/.test(v) ? (parseFloat(v) / 100) * h : NaN);
    const start = len(cs.scrollPaddingBlockStart), end = len(cs.scrollPaddingBlockEnd);
    if (Number.isNaN(start) || Number.isNaN(end)) return;
    /* covered at the end: the scroll padding there, and the room kept clear of Jump to latest while it shows. Paging up
       from the end brings the button in over the page it lands on: that page is sized for it (the room it will keep,
       over the room the list keeps at its end) */
    const shownNow = el.hasAttribute('data-jump');
    /* a length in a CSS variable, resolved: in px as read where it is registered, laid out on a probe where it is not
       (Firefox before 128 reads a calc() as written: the dock's end inset, the focus clearance) */
    const length = (name: string) => {
      const v = cs.getPropertyValue(name).trim();
      if (v === '' || /^-?[\d.]+px$/.test(v)) return parseFloat(v) || 0;
      const probe = el.ownerDocument.createElement('div');
      probe.style.cssText = `position: absolute; visibility: hidden; inline-size: 0; block-size: var(${name}, 0px)`;
      el.appendChild(probe);
      const px = probe.offsetHeight;   /* layout px, as clientHeight and the scroll padding (not a transform's) */
      probe.remove();
      return px || 0;
    };
    let below = end + (shownNow ? length('--sg-messagelist-focus-clearance') : 0);
    if (!down && !shownNow) below = Math.max(below, length('--sg-messagelist-end-inset') + clear);
    const seen = h - start - below;
    if (!(seen >= 1)) return;
    const step = seen * 0.875;
    e.preventDefault();
    if (!down && followRef.current) holdWrites(GESTURE_MS, true);
    const now = performance.now(), max = el.scrollHeight - h, p = paging.current;
    const from = p && now < p.until && Math.abs(el.scrollTop - p.to) > 1 ? p.to : el.scrollTop;
    const to = Math.max(0, Math.min(max, from + (down ? step : -step)));
    paging.current = { to, until: now + 700 };
    if (typeof el.scrollTo === 'function') el.scrollTo({ top: to, behavior: reducesMotion(el) ? 'instant' as ScrollBehavior : 'smooth' });
    else el.scrollTop = to;
  };
  const tabAcross = (e: { shiftKey: boolean; preventDefault(): void }) => {
    const c = committed.current, m = c.model, el = scroller.current;
    if (!c.windowed || !m || !el) return;
    const active = activeIn(el) as HTMLElement | null;   /* its own root: in a shadow root, the page's is the host */
    const li = active?.closest?.('.sg-messagelist__row');
    const k = li ? keyOfEl.current.get(li) : undefined;
    const i = k === undefined ? undefined : m.index.get(k);
    if (!li || !active || i === undefined) return;
    const step = e.shiftKey ? -1 : 1;
    /* something to take the focus in the same message, past the focus: the browser moves there */
    let on: Element = active;   /* in a shadow root of the message's too */
    while (on.shadowRoot?.activeElement) on = on.shadowRoot.activeElement;
    const own = focusables(li as HTMLElement), at = own.indexOf(on as HTMLElement);
    if (active === li) { if (step > 0 && own.length) return; }
    else if (at < 0 || (step > 0 ? at < own.length - 1 : at > 0)) return;
    /* the messages ahead, a few at a time: mounted (with the ones before them, so the run has no gap) where they
       were not, until one has something to take the focus */
    const ahead: ItemKey[] = [];
    for (let j = i + step; ahead.length < TAB_REACH && j >= 0 && j < m.keys.length;) {
      const chunk: ItemKey[] = [];
      for (; chunk.length < TAB_STEP && ahead.length + chunk.length < TAB_REACH && j >= 0 && j < m.keys.length; j += step) chunk.push(m.keys[j]);
      ahead.push(...chunk);
      if (chunk.some((x) => !rowEl.current.has(x))) placeWin(true, { pins: ahead });
      if (chunk.some((x) => { const r = rowEl.current.get(x); return r && focusables(r).length > 0; })) return;
    }
    /* the start or the end of the messages: Tab leaves the list */
    const atEdge = ahead.length < TAB_REACH;
    if (!ahead.length || atEdge) return;
    const last = rowEl.current.get(ahead[ahead.length - 1]);
    if (!last) return;
    e.preventDefault();
    last.tabIndex = -1;
    last.addEventListener('blur', () => last.removeAttribute('tabindex'), { once: true });
    last.focus();
  };

  /* ---- mount: the observer, and the listeners that tell a reader's move from the list's own */
  useIsoLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    setInstalled(true);
    const o = observer();
    /* everything observed, the history controls and the jump button too (React 18's Strict Mode replays this effect
       without attaching their refs again). The list by its border box: room kept at its end for something floating
       over the scroller's bottom (--sg-messagelist-end-inset, its end padding) changes no row, and a change of it is
       settled as any resize is: followed to the end, or the messages in view kept in place */
    if (o) {
      o.observe(el);
      if (list.current) o.observe(list.current, { box: 'border-box' });
      for (const x of [headEl.current, jumpEl.current]) if (x) o.observe(x);
      for (const li of rowEl.current.values()) o.observe(li);
    }
    /* a nested scroller (a code block) that can take an upward move takes it: not the list's to wait for */
    const nestedTakes = (target: EventTarget | null) => {
      for (let x = target instanceof Element ? target : null; x && x !== el; x = x.parentElement) {
        if (x.scrollHeight > x.clientHeight + 1 && x.scrollTop > 0) {
          const oy = getComputedStyle(x).overflowY;
          if (oy === 'auto' || oy === 'scroll') return true;
        }
      }
      return false;
    };
    const hold = (target: EventTarget | null) => { if (followRef.current && !nestedTakes(target)) holdWrites(GESTURE_MS, true); };
    const wheel = (e: WheelEvent) => { if (e.deltaY < 0 && !e.ctrlKey) hold(e.target); };
    let ty = 0;
    const touchStart = (e: TouchEvent) => { ty = e.touches[0]?.clientY ?? 0; };
    const touchMove = (e: TouchEvent) => { const y = e.touches[0]?.clientY ?? ty; if (y - ty > 2) hold(e.target); ty = y; };
    const onKey = (e: KeyboardEvent) => {
      if (e.target !== el) return;
      if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Home' || (e.key === ' ' && e.shiftKey)) hold(el);
      /* End: the latest message, at once, and followed, whether or not the list moves (in place of the browser's own,
         perhaps smooth, scroll, which would run on under the list's writes) */
      if (e.key === 'End' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        suspendUntil.current = 0; paging.current = null;   /* a page key after it goes from the end */
        request(true, true);
        if (pending.current !== 'start') pending.current = 'end';   /* at first, the end of the first messages still waits */
        ownMove.current = true;
        try { placeWin(true, { toEnd: true }); } finally { ownMove.current = false; }
        writeTop(el.scrollHeight - el.clientHeight);
        if (pending.current === 'end') pending.current = null;
      }
    };
    /* the scrollbar held: the list does not pull the view while it is dragged */
    const win = el.ownerDocument.defaultView ?? window;
    let held = -1;
    const down = (e: PointerEvent) => { if (e.target === el && !holding.current) { holding.current = true; held = e.pointerId; } };
    /* let go: the drag's last move is the reader's (it may leave the end) before anything held is written */
    const up = () => {
      if (!holding.current) return;
      holding.current = false;
      sample();
      if (missed.current && !suspended()) { missed.current = false; settle(places()); }
      schedule();
    };
    /* heard before the page can stop it, for the pointer that pressed; or the window left with it down */
    const letGo = (e: PointerEvent) => { if (e.pointerId === held) up(); };
    const scroll = () => schedule();
    el.addEventListener('scroll', scroll, { passive: true });
    el.addEventListener('wheel', wheel, { passive: true });
    el.addEventListener('touchstart', touchStart, { passive: true });
    el.addEventListener('touchmove', touchMove, { passive: true });
    el.addEventListener('keydown', onKey);
    el.addEventListener('pointerdown', down);
    win.addEventListener('pointerup', letGo, true);
    win.addEventListener('pointercancel', letGo, true);
    win.addEventListener('blur', up);
    return () => {
      el.removeEventListener('scroll', scroll); el.removeEventListener('wheel', wheel);
      el.removeEventListener('touchstart', touchStart); el.removeEventListener('touchmove', touchMove);
      el.removeEventListener('keydown', onKey); el.removeEventListener('pointerdown', down);
      win.removeEventListener('pointerup', letGo, true); win.removeEventListener('pointercancel', letGo, true); win.removeEventListener('blur', up);
      holding.current = false;   /* hidden with it held (Suspense): its release is not heard here */
      clearTimeout(wait.current);
      cancelAnimationFrame(raf.current); raf.current = 0;
      ro.current?.disconnect(); ro.current = null;
    };
  }, []);

  /* ---- the count: messages not seen before, appended after the tail while away. The first messages (a first page
     that came late, too) are the baseline; a key seen since then (a message removed and sent again) is not new */
  const seen = useRef<{ keys: Set<ItemKey>; prev: ItemKey[]; base: boolean }>({ keys: new Set(), prev: [], base: false });
  const counted = useRef(new Set<ItemKey>());
  useIsoLayoutEffect(() => {
    const s = seen.current, ks = model.keys;
    if (!ks.length) return;
    if (s.base && !followRef.current) {
      /* the last of the previous messages still there: new ones after it count (the tail removed in the same update,
         [A, B, C] to [A, B, D], leaves B); none still there is a different history: a new baseline */
      let t = -1;
      for (let i = s.prev.length - 1; i >= 0 && t < 0; i--) t = model.index.get(s.prev[i]) ?? -1;
      if (t < 0) counted.current.clear();
      else {
        for (let i = t + 1; i < ks.length; i++) if (!s.keys.has(ks[i])) counted.current.add(ks[i]);
        for (const k of [...counted.current]) if (!model.index.has(k)) counted.current.delete(k);   /* removed since */
      }
      setCount(counted.current.size);
    }
    for (const k of ks) s.keys.add(k);
    s.base = true; s.prev = ks;
  }, [model.keys]);
  /* following again: the count gone; to the end once the commit has drawn the window there */
  const wasFollowing = useRef(following);
  useIsoLayoutEffect(() => {
    if (following === wasFollowing.current) return;
    wasFollowing.current = following;
    if (!following) return;
    counted.current.clear(); setCount(0); setBelow(false);
    placeWin(false, { toEnd: true });
    settle(places());
  }, [following]);

  const jumpEl = useRef<HTMLButtonElement | null>(null);
  const jumpRef = useCallback((el: HTMLButtonElement | null) => { jumpEl.current = el; if (el) observer()?.observe(el); }, []);
  const headEl = useRef<HTMLDivElement | null>(null);
  const jump = () => {
    const el = scroller.current;
    if (!el || !shown) return;
    /* the button goes: if it had the focus, the scroller takes it, without scrolling */
    if (holdsFocus(jumpEl.current)) el.focus({ preventScroll: true });
    counted.current.clear();
    suspendUntil.current = 0;
    paging.current = null;
    request(true, true);
    if (pending.current !== 'start') pending.current = 'end';
    ownMove.current = true;
    try { flushSync(() => { setBelow(false); setCount(0); placeWin(false, { toEnd: true }); }); } finally { ownMove.current = false; }
    /* once at the end, the jump is done: a controlled follow={false} does not follow the next message */
    writeTop(el.scrollHeight - el.clientHeight);
    if (pending.current === 'end') pending.current = null;
  };

  /* ---- the jump button: an opacity change as it comes and goes */
  const [jumpMounted, setJumpMounted] = useState(false);
  useIsoLayoutEffect(() => {
    if (shown) { if (!jumpMounted) setJumpMounted(true); return; }
    if (!jumpMounted) return;
    const b = jumpEl.current, el = scroller.current;
    if (b && el && holdsFocus(b)) el.focus({ preventScroll: true });
    if (!b || typeof b.animate !== 'function') { setJumpMounted(false); return; }
    /* from where its fade-in had got to (in a dock it waits for the content above to go first, #302): one that had not
       shown yet goes at once */
    const from = Number(getComputedStyle(b).opacity);
    if (!(from > 0.01)) { setJumpMounted(false); return; }
    let live = true, done = false;
    const a = play(b, [{ opacity: from }, { opacity: 0 }], { duration: timing.leave * from, easing: easing.exit, fill: 'forwards' });
    Promise.resolve(a.finished).then(() => { done = true; if (live) setJumpMounted(false); }, () => {});
    /* shown again on its way out (the reader left the end again): back from where it is, not at once in full */
    return () => {
      live = false;
      const now = done ? 1 : Number(getComputedStyle(b).opacity);
      /* one opacity animation through the reversal: an entrance it interrupted is dropped too, so none ends below 1 */
      if (!done) for (const x of b.getAnimations?.() ?? []) if (x !== a && 'opacity' in (((x as Animation).effect as KeyframeEffect | null)?.getKeyframes?.()[0] ?? {})) x.cancel();
      a.cancel?.();
      if (b.isConnected && now < 0.99) play(b, [{ opacity: now }, { opacity: 1 }], { duration: timing.appear * (1 - now), easing: 'ease-out' });
    };
  }, [shown, jumpMounted]);
  /* the button out of the scroller's view: where little of the list is left to see (a floating composer taller than
     the room above it), the room under the button puts it above the view's top. It is hidden then (out of the Tab
     order, not read), and shown again once it fits, rather than taking the focus with its ring cut off; the focus it
     had goes to the scroller, and the list no longer says it shows (data-jump): no room kept clear of it, and a
     ComposerDock keeps its content above the card. Watched by its place, not its size: the room under it changes
     without either resizing */
  const [cramped, setCramped] = useState(false);
  useIsoLayoutEffect(() => {
    const b = jumpEl.current, el = scroller.current;
    if (!jumpMounted || !b || !el || typeof IntersectionObserver === 'undefined') { setCramped(false); return; }
    const io = new IntersectionObserver((entries) => {
      /* the root's bounds already 4 px in from the view's top (the focus ring's room) */
      const e = entries[entries.length - 1], top = e.rootBounds?.top;
      const out = top !== undefined && e.boundingClientRect.top < top;
      if (out && holdsFocus(b)) el.focus({ preventScroll: true });
      setCramped(out);
    }, { root: el, threshold: [0, 1], rootMargin: '-4px 0px 0px 0px' });
    io.observe(b);
    return () => io.disconnect();
  }, [jumpMounted]);

  /* ---- buttons that go while they hold the focus hand it to the scroller (the last page loaded, Show all pressed) */
  const lostFocus = useRef(false);
  const loadRef = useMemo(() => watchFocus(lostFocus), []), allRef = useMemo(() => watchFocus(lostFocus), []);
  useIsoLayoutEffect(() => {
    if (!lostFocus.current) return;
    lostFocus.current = false;
    const el = scroller.current, d = el?.ownerDocument;
    if (el && d && (!d.activeElement || d.activeElement === d.body)) el.focus({ preventScroll: true });
  });
  /* the history controls change size as they load and fail: observed, so the messages in view hold */
  const headRef = useCallback((el: HTMLDivElement | null) => { headEl.current = el; if (el) observer()?.observe(el); }, []);
  /* a load that fails from the button, which keeps the focus: the failure's line appears under it and the messages
     in view hold their place, which pushes the button up out of view. Once the list has held them (this observer is
     made after the list's, so it reads what the list has put there) the list moves back just enough to show the button
     whole, its focus ring's room kept, through the list's own writer (so the move is not read as the reader's).
     Armed by the failure only: no other change of the history controls' size moves the list (#302) */
  const failFix = useRef(false);
  const headShown = Boolean(onLoadOlder);   /* the load button is there only with it */
  useIsoLayoutEffect(() => {
    const b = headEl.current?.querySelector('.sg-messagelist__load');
    /* only for a button still at least partly in view: one the reader has scrolled away from while the request ran
       stays where they left it */
    const el = scroller.current, br = b?.getBoundingClientRect(), vr = el?.getBoundingClientRect();
    failFix.current = failed && !!b && b.contains((b.getRootNode() as Document | ShadowRoot).activeElement) && !!br && !!vr && br.bottom > vr.top && br.top < vr.bottom;
  }, [failed]);
  useIsoLayoutEffect(() => {
    const head = headEl.current, el = scroller.current;
    if (!headShown || !head || !el || typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(() => {
      if (!failFix.current) return;
      failFix.current = false;
      const b = head.querySelector('.sg-messagelist__load');
      if (!b || !b.contains((b.getRootNode() as Document | ShadowRoot).activeElement)) return;
      /* in the scroller's own pixels; 4: the focus ring's room */
      const r = el.getBoundingClientRect(), k = scaleOf(el, r);
      const over = (r.top - b.getBoundingClientRect().top) / k + el.clientTop + 4;
      if (over > 0) writeTop(Math.max(0, el.scrollTop - over));
    });
    o.observe(head);
    return () => o.disconnect();
  }, [headShown]);
  /* earlier messages put above the load button while it holds the focus (pressed, or the reader near the top): once
     that commit has been laid out and the list has held the messages in view, the button is above the view (wholly,
     or its focus ring cut at the top), where the reader is not. The focus goes to the scroller, as it does when the
     button goes. A prepend only: the first message before is still there, with new ones before it (a first message
     removed or moved is not one) */
  const seenIndex = useRef(model.index), pendingFocus = useRef(0);
  const holds = (b: Element | null | undefined): b is Element => !!b && b.contains((b.getRootNode() as Document | ShadowRoot).activeElement);
  useIsoLayoutEffect(() => {
    const before = seenIndex.current, first = model.keys.find((k) => before.has(k));
    seenIndex.current = model.index;
    /* a prepend: new messages before the one that was first, which is still the first of those that were there (the
       messages before it are new by how it was found; a reorder or the first one removed is not a prepend) */
    const at = first === undefined ? -1 : model.index.get(first)!;
    if (at <= 0 || before.get(first!) !== 0) return;
    if (pendingFocus.current) return;   /* one already waits for the frame (a later commit does not cancel it) */
    pendingFocus.current = requestAnimationFrame(() => {
      pendingFocus.current = 0;
      const el = scroller.current, b = el?.querySelector('.sg-messagelist__load');
      if (!el || !holds(b)) return;
      const r = el.getBoundingClientRect(), k = scaleOf(el, r);
      if ((b.getBoundingClientRect().top - r.top) / k < el.clientTop + 4) el.focus({ preventScroll: true });   /* in its own pixels; 4: the ring */
    });
  }, [model.keys]);
  useEffect(() => () => cancelAnimationFrame(pendingFocus.current), []);

  /* the scroller, kept through a change of the forwarded ref (React detaches the old one first: the commit's own
     handlers, which run before the ref is attached again, still have it). A callback ref's cleanup (React 19) is kept
     and run as it is detached, in place of the call with null */
  const sectionRef = useMemo(() => {
    let cleanup: (() => void) | undefined;
    return (el: HTMLElement | null) => {
      if (el) scroller.current = el;
      if (typeof ref === 'function') {
        if (el) { const r = (ref as (x: HTMLElement | null) => unknown)(el); cleanup = typeof r === 'function' ? (r as () => void) : undefined; }
        else if (cleanup) { const c = cleanup; cleanup = undefined; c(); }
        else ref(null);
      } else if (ref) ref.current = el;
    };
  }, [ref]);

  /* ---- render */
  const own = ariaLabelledby?.trim() ? { 'aria-labelledby': ariaLabelledby } : { 'aria-label': ariaLabel?.trim() ? ariaLabel : labels.conversation ?? words.conversation };
  const showAllShown = (virtualize ?? n > ALL_UP_TO) && !all;
  const o = windowed && installed ? offsetsOf(model, est.current.h) : null;
  const render = renderItem as (item: unknown) => ReactNode;
  const segments: [number, number][] = [];
  if (windowed) {
    for (const i of range.pins.filter((i) => i < range.start)) segments.push([i, i + 1]);
    segments.push([range.start, range.end]);
    for (const i of range.pins.filter((i) => i >= range.end)) segments.push([i, i + 1]);
  } else segments.push([0, n]);
  const children: ReactNode[] = [];
  let at = 0;
  segments.forEach(([s, e], j) => {
    if (o && (s > at || j === 0)) children.push(<li key={`gap:${j}`} className="sg-messagelist__spacer" aria-hidden="true" style={{ blockSize: `${o[s] - o[at]}px` }} />);
    for (let i = s; i < e; i++) {
      const k = keys[i], d = dayFor(i);
      rendered.push(k);
      children.push(<Row key={typeof k === 'number' ? `n:${k}` : `s:${k}`} k={k} item={items[i]} render={render} reg={reg}
        day={d?.[0]} dayText={d?.[1]} pos={windowed ? i + 1 : undefined} size={windowed ? n : undefined} />);
    }
    at = e;
  });
  if (o && at < n) children.push(<li key="gap:end" className="sg-messagelist__spacer" aria-hidden="true" style={{ blockSize: `${o[n] - o[at]}px` }} />);

  const jumpText = labels.jumpToLatest ?? words.jumpToLatest;
  const countText = count > 0 ? (labels.newMessages ?? words.newMessages)(count, numFmt.format(count)) : null;
  return (
    <section
      ref={sectionRef}
      tabIndex={0}
      className={cx('sg-messagelist', className)}
      style={style}
      data-jump={(shown && !cramped) || undefined}
      {...rest}
      {...own}
      onFocus={(e) => { const li = (e.target as Element).closest?.('.sg-messagelist__row'); const k = li && keyOfEl.current.get(li); focused.current = k ?? null; onFocus?.(e); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) focused.current = null; onBlur?.(e); }}
      /* Tab, after the message's own handlers (an editor that keeps Shift+Tab keeps it) */
      onKeyDown={(e: ReactKeyboardEvent<HTMLElement>) => { onKeyDown?.(e); if (e.key === 'Tab' && !e.defaultPrevented && !e.ctrlKey && !e.metaKey) tabAcross(e); else page(e); }}
    >
      {(onLoadOlder || showAllShown) && (
        <div ref={headRef} className="sg-messagelist__head">
          {(canLoad || showAllShown) && (
            <div className="sg-messagelist__controls">
              {canLoad && (
                <Button ref={loadRef} variant="plain" size="sm" className="sg-messagelist__load" aria-disabled={loading || undefined}
                  startIcon={loading ? <span className="sg-messagelist__spinner" aria-hidden="true"><Spinner size={16} /></span> : undefined}
                  onClick={() => { if (!loading) load(); }}>
                  {loading ? labels.loadingOlder ?? words.loadingOlder : labels.loadOlder ?? words.loadOlder}
                </Button>
              )}
              {showAllShown && (
                <Button ref={allRef} variant="plain" size="sm" className="sg-messagelist__all" onClick={() => setAll(true)}>{labels.showAll ?? words.showAll}</Button>
              )}
            </div>
          )}
          {onLoadOlder && (
            <div role="status" className="sg-messagelist__status">
              {failed && canLoad && !loading && <><ErrorIcon className="sg-messagelist__alert" /><span>{labels.loadOlderFailed ?? words.loadOlderFailed}</span></>}
            </div>
          )}
        </div>
      )}
      <ol ref={list} role="list" className="sg-messagelist__list">{children}</ol>
      {/* room at the end while the button shows, so the last message's actions scroll clear of it */}
      {shown && <div className="sg-messagelist__clear" aria-hidden="true" style={{ blockSize: `${clear}px` }} />}
      {(shown || jumpMounted) && (
        <div className="sg-messagelist__jump" data-leaving={shown ? undefined : ''} data-cramped={cramped || undefined}>
          <Button ref={jumpRef} variant="glass" className="sg-messagelist__jump-button" startIcon={<DownGlyph />}
            tabIndex={shown ? undefined : -1} aria-hidden={shown ? undefined : true} onClick={jump}>
            {jumpText}{countText && <>{' '}<span className="sg-messagelist__dot" aria-hidden="true">·</span>{' '}<span className="sg-messagelist__count">{countText}</span></>}
          </Button>
        </div>
      )}
      <Keeper take={take} put={put} />
    </section>
  );
}) as <T>(props: MessageListProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
