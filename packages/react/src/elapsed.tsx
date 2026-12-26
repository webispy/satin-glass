/* Internal: time and folding shared by Thinking (#15) and the agent components (#19–#21). Not exported from the
   package.
   - Times are Unix epoch milliseconds (`Date.now()`). A live clock counts from a start to now, moved by the app's
     `clockOffset` (the server's now minus this device's, in ms), so a wait measured on the server reads the same after
     a reload on a device whose clock is off. A finished span is end − start, from the same clock, and needs no offset.
   - A finished span is written short to be seen ("380 ms", "1.2 sec", "1 min 5 sec") and in full words to be heard
     ("1.2 seconds"); Thinking keeps its own whole-second words ("Thought for 12 seconds").
   - The fold is Thinking's disclosure motion: the panel's height on the smooth spring, the details unfolding
     from the header on the pop spring, the chevron turning with the height; reduced motion changes it at once. */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { loop, motionFor, prefersReducedMotion, Spring } from '@satin-glass/core';
import { useIsoLayoutEffect } from './utils';
import { languageOf } from './words';
import { nf } from './chart-format';

/* the language the built-in words are written in: Korean for 'ko', English for anything else (messagesFor) */
export const wordsLocale = (loc: string) => (/^(ko|en)$/.test(languageOf(loc)) ? loc : 'en-US');

/* the element that has the focus in `el`'s own tree: its root's active element, so a focused shadow host or a frame
   counts as the element inside it */
export const activeIn = (el: Element) => {
  const r = el.getRootNode() as Document | ShadowRoot;
  return 'activeElement' in r ? r.activeElement : null;
};

/* the longest delay setTimeout takes (2^31 − 1 ms); a longer one fires at once */
export const MAX_DELAY = 2_147_483_647;

export const usable = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

/* a finished span from two times on one clock, or null when either is missing, not a number, or the end comes first */
export const spanOf = (start: number | undefined, end: number | undefined) => (usable(start) && usable(end) && end >= start ? end - start : null);

type Unit = 'hour' | 'minute' | 'second';
/* a whole number of seconds as words, each unit in the locale's own writing ("1 minute 5 seconds", "1분 5초"):
   unit by unit with Intl.NumberFormat, not Intl.DurationFormat, so the server and the browser write the same; each
   formatter is kept for its locale and options and shared (a SpanChart writes spans on every tick) */
export function formatDuration(seconds: number, locale: string, display: 'long' | 'short' = 'long'): string {
  const s = Math.max(0, Math.floor(seconds));
  const parts: [number, Unit][] = [[Math.floor(s / 3600), 'hour'], [Math.floor((s % 3600) / 60), 'minute'], [s % 60, 'second']];
  const shown = parts.filter(([n]) => n > 0);
  return (shown.length ? shown : [parts[2]]).map(([n, unit]) => nf(locale, { style: 'unit', unit, unitDisplay: display }).format(n)).join(' ');
}

/* a finished span in ms: under a second in whole milliseconds, under ten seconds to one decimal (no trailing .0),
   then whole seconds, minutes and hours as formatDuration writes them; each cut down, never up (as formatDuration's
   whole seconds), so a span never reads longer than it took nor crosses into the next form. `short` to be seen
   (the locale's own short units), `long` to be heard */
export function formatSpan(ms: number, locale: string, display: 'long' | 'short' = 'short'): string {
  const v = Math.max(0, ms);
  if (v < 1000) return nf(locale, { style: 'unit', unit: 'millisecond', unitDisplay: display, maximumFractionDigits: 0 }).format(Math.floor(v));
  if (v < 10_000) return nf(locale, { style: 'unit', unit: 'second', unitDisplay: display, maximumFractionDigits: 1 }).format(Math.floor(v / 100) / 10);
  return formatDuration(v / 1000, locale, display);
}

/* a live clock: m:ss from `startedAt` (moved by `offset`), recomputed from the timestamps at every tick (a background
   tab whose timers were held back shows the right time when it ticks again), on the second; empty on the server and
   at hydration. Its own leaf, so only it renders every second */
export function ElapsedClock({ startedAt, offset = 0, locale, className }: { startedAt?: number; offset?: number; locale: string; className: string }) {
  const [secs, setSecs] = useState<number | null>(null);
  const off = usable(offset) ? offset : 0;
  useEffect(() => {
    if (!usable(startedAt)) { setSecs(null); return; }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const ms = Date.now() + off - startedAt;
      /* a start in the future counts as now */
      setSecs(Math.max(0, Math.floor(ms / 1000)));
      timer = setTimeout(tick, Math.min(MAX_DELAY, ms < 0 ? -ms : 1000 - (ms % 1000)));
    };
    tick();
    return () => clearTimeout(timer);
  }, [startedAt, off]);
  const [mins, two] = useMemo(() => [new Intl.NumberFormat(locale, { useGrouping: false }), new Intl.NumberFormat(locale, { useGrouping: false, minimumIntegerDigits: 2 })], [locale]);
  return (
    /* a timer that is not announced: the name around it stays the same while the seconds go by */
    <time className={className} role="timer" aria-live="off" dateTime={secs === null ? undefined : `PT${secs}S`}>
      {/* m:ss left to right in a right-to-left row too, isolated from it; the element itself follows the row */}
      <bdi dir="ltr">{secs === null ? '' : `${mins.format(Math.floor(secs / 60))}:${two.format(secs % 60)}`}</bdi>
    </time>
  );
}

export type FoldRun = { s: Spring; P: Spring; stop: (() => void) | null; rest: (() => void) | null };
export const newFold = (el: HTMLElement, open: boolean): FoldRun => ({ s: new Spring(0, 'smooth', el), P: new Spring(open ? 1 : 0, 'pop', el), stop: null, rest: null });

/* a motion stopped where it was going: the springs at their targets, the loop gone, the styles back to the sheet */
export function settleFold(r: FoldRun) {
  r.stop?.(); r.stop = null;
  r.s.jump(r.s.target); r.P.jump(r.P.target);
  r.rest?.(); r.rest = null;
}

/* the motion itself, for useFold and for a DataTable's row details (#31), whose chevron is in another row: `region`'s
   height from where it is to `con`'s (or to nothing), `con` unfolding from its top edge, and `turn` told how far open it
   is (0 to 1, past 1 with the spring's overshoot; null: at rest, the stylesheet's). `onEnd` once at rest, at once under
   reduced motion */
export function moveFold(r: FoldRun, item: HTMLElement, region: HTMLElement, con: HTMLElement, open: boolean, turn?: (share: number | null) => void, onEnd?: () => void) {
  let full = con.offsetHeight || 1;
  const sq = motionFor(item).squash;
  const sx0 = 0.98 - sq * 0.15, sy0 = 0.92 - sq * 2.6;
  /* the styles the motion owns, given back to the stylesheet */
  r.rest = () => { region.style.height = ''; turn?.(null); con.style.transform = ''; con.style.transformOrigin = ''; onEnd?.(); };
  if (prefersReducedMotion(item)) { settleFold(r); return; }
  if (!r.stop) { r.s.set('smooth', item); r.s.jump(open ? 0 : full); r.P.set('pop', item); r.P.jump(open ? 0 : 1); }
  r.s.target = open ? full : 0;
  r.P.target = open ? 1 : 0;
  const paint = () => {
    region.style.height = `${Math.max(0, r.s.value).toFixed(2)}px`;
    /* the chevron turns with the height, overshooting with it, as the accordion's */
    turn?.(r.s.value / full);
    const q = 1 - r.P.value;
    con.style.transformOrigin = '50% 0';
    con.style.transform = `scale(${(1 - q * (1 - sx0)).toFixed(4)}, ${(1 - q * (1 - sy0)).toFixed(4)})`;
  };
  paint();
  r.stop?.();
  r.stop = loop((dt) => {
    /* motion reduced while it runs: it lands at once */
    if (prefersReducedMotion(item)) { settleFold(r); return false; }
    /* read before this frame writes: the details' height, which streaming text can grow while the panel opens */
    if (r.s.target !== 0) { const h = con.offsetHeight; if (h > 0 && h !== full) { full = h; r.s.target = h; } }
    r.s.step(dt); r.P.step(dt);
    const landed = r.s.target === 0 && r.s.value <= 0.5;
    if (landed) r.s.jump(0);
    paint();
    if (!landed && !(r.s.settled && r.P.settled)) return;
    /* at rest the stylesheet holds it: auto height when open, none when closed */
    settleFold(r);
    return false;
  });
}

/** The disclosure motion of a block `${b}` whose parts are `${b}__head` (holding `${b}__chevron`), `${b}__panel` and
    its `${b}__content`, all direct: opened or closed, the panel's height runs on the smooth spring from where it is,
    the details unfold from the header on the pop spring (held at their top edge, from flat, by the personality's
    squash) and the chevron turns with the height; closing folds them back and lands as soon as it is
    shut. Reduced motion: the height changes at once (the stylesheet fades the details in). Details that grow while the
    panel opens (still being written) are followed. Closed by the app while the reader was in the details, the focus
    goes to `trigger` first. Returns whether the panel is shut (inert): a commit after it closes, so the focus can leave
    it first; from the first render when it starts closed, server markup included. */
export function useFold(root: RefObject<HTMLElement | null>, trigger: RefObject<HTMLElement | null>, open: boolean, b: string): boolean {
  const [shut, setShut] = useState(!open);
  const run = useRef<(FoldRun & { open: boolean }) | null>(null);
  useIsoLayoutEffect(() => {
    const item = root.current;
    if (!item) return;
    const region = item.querySelector<HTMLElement>(`:scope > .${b}__panel`);
    if (!open && region) {
      const at = activeIn(region);
      if (at && region.contains(at)) trigger.current?.focus({ preventScroll: true });
    }
    setShut(!open);
    const r = run.current;
    if (!r) { run.current = { ...newFold(item, open), open }; return; }
    if (r.open === open) return;
    r.open = open;
    const chev = item.querySelector<HTMLElement>(`:scope > .${b}__head .${b}__chevron`);
    const con = region?.querySelector<HTMLElement>(`:scope > .${b}__content`);
    if (!region || !con) { settleFold(r); return; }
    moveFold(r, item, region, con, open, chev ? (share) => { chev.style.transform = share === null ? '' : `rotate(${(share * 180).toFixed(2)}deg)`; } : undefined);
  }, [open]);
  /* unmounted, or hidden by Suspense or Activity: a motion under way lands where it was going and gives its styles
     back, so the part shown again is at rest in the state it has */
  useIsoLayoutEffect(() => () => { if (run.current) settleFold(run.current); }, []);
  return shut;
}
