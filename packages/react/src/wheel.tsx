/* Wheels (0.3): a column of values that scrolls under a fixed selection band — for picking one of many quickly
   (a year out of a century, an hour and a minute). Built on native scrolling, so a finger flick or a trackpad keeps
   its platform momentum; a mouse can drag it (with a fling), the wheel scrolls it, a click on a row brings that row
   to the band. The row in the band is drawn a little larger and the others recede (smaller, fainter); the band is a
   raised lens like the segmented control's chosen segment. Coming to rest, the wheel does not snap: the library's
   spring pulls the nearest row into the lens (surface tension — a touch past it and back with the livelier
   personalities). While a hand turns it, the lens squeezes the way the rows go and pops back when they stop (see
   the lens below). Drawn per frame, transforms and opacity only; none of the motion with reduced motion.
   For assistive technology each column is a spinbutton: arrows step, PageUp / PageDown jump `pageStep` rows,
   Home / End go to the ends, typing digits or letters jumps to the first row that starts with them. */
import { forwardRef, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type ReactElement, type ReactNode, type Ref, type ButtonHTMLAttributes } from 'react';
import { createContext } from './context';
import { Spring, drag, loop, motionFor, motionOf, prefersReducedMotion, type Placement } from '@satin-glass/core';
import { boxed, chain, cx, LangCtx, mergeRefs, pickerName, startsWithTyped, useLabelText, useControllable, useIsoLayoutEffect, useResettable, useStableId, useLatest } from './utils';
import { useFormField } from './form-field';
import { Portal, useGlassLight, useTheme } from './foundation';
import { glassClass } from './glass-class';
import { Button } from './button';
import { useShutWhenDisabled } from './fieldset';
import { PickerClear, useOffersClear } from './picker-clear';
import { onPanelTab, useAnchored } from './overlay-hooks';
import { PickerSheet, usePresentation } from './picker-sheet';
import { advanceLens, newLensState, SQUEEZE_W, type LensState } from './wheel-lens';
import { fallbackLang, isSupplied, useLocaleOf, useMessages } from './messages';
import { toTimeString } from './time-string';
import { minuteStepOf, nextRow, pad, parseTime as parse, timeLocale, WheelBesideCtx, WheelFlush, type WheelFlushSet } from './wheel-shared';
export { toTimeString };

/* high contrast where the element is: its nearest theme's, or, where that leaves it to the system or there is none, the
   system's setting (as the stylesheet's --_hc, foundation.css) */
const highContrastAt = (el: Element): boolean => {
  const at = el.closest('[data-sg-theme]'), theme = at?.getAttribute('data-sg-theme');
  const asked = theme === 'system' ? at!.getAttribute('data-sg-contrast') : theme == null ? 'system' : theme.endsWith('-hc') ? 'more' : 'standard';
  return asked !== 'system' ? asked === 'more' : typeof matchMedia === 'function' && matchMedia('(prefers-contrast: more)').matches;
};

/** one row of a Wheel (its `options`) */
export type WheelOption<T> = {
  /** the value this option stands for: what `value` and `onChange` carry when it is chosen */
  value: T;
  /** the row's text, read as the value; typing its first letters on the column jumps to it. When every row's text
      starts with a whole number (10, 05, 1월, 2026년) and the numbers strictly increase or strictly decrease down the
      column, that number is the column's numeric value for assistive technology; otherwise the value is the row's
      position, announced as its text */
  label: string;
  /** shown, but passed over: the wheel does not stop on it, and typing does not find it */
  disabled?: boolean;
};
export type WheelProps<T> = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'onChange' | 'defaultValue' | 'tabIndex' | 'aria-valuenow' | 'aria-valuemin' | 'aria-valuemax' | 'aria-valuetext' | 'aria-disabled'> & {
  /** the rows, top to bottom; disabled ones are passed over */
  options: readonly WheelOption<T>[];
  value?: T; defaultValue?: T;
  /** called once the wheel comes to rest on a row (or at once from the keyboard) */
  onChange?: (value: T) => void;
  'aria-label': string;
  /** rows moved by PageUp / PageDown (default 5) */
  pageStep?: number;
  /** where the text sits in the column (default 'center') */
  align?: 'start' | 'center' | 'end';
  /** Enter / Space on the column (a picker can close, a calendar can go back to its days) */
  onCommit?: () => void;
  /** shown but not turned: no scrolling, dragging, clicks or keys, and out of the tab order */
  disabled?: boolean;
  /** the column's id (the spinbutton's) */
  id?: string;
  /** class for the wheel's outer box (the spinbutton inside takes the ref and the other attributes) */
  className?: string;
  /** style for the wheel's outer box */
  style?: CSSProperties;
};

/* ------------------------------------------------------------------------------------------------ the lens
   One lens per group (a lone wheel has its own): a still raised chip the rows turn under — the same raised surface as
   the segmented control's chosen segment, with no panel behind the column. */
const GroupContext = /* @__PURE__ */ createContext<{ disabled: boolean } | null>(null);
const Lens = () => <span className="sg-wheels__lens" aria-hidden="true" />;

/* The lens squeezes, in the switch's language: its two edges ride their own springs. When a hand turns the wheel the
   rows drag the lens the way they travel — the trailing edge is pulled in, so the lens squashes against its leading
   edge and widens a touch (as the switch's knob squashes against the rail); each row that crosses knocks that edge a
   little further in; when the wheel lands on its row, the edge springs back on the personality's pop spring, out
   past the lens's size and home. It answers the rows, not the input: pushing on at an end moves nothing, so the lens stays still, and
   the spring that pulls the last row into place only keeps a squeeze going, never starts one. A short turn (one
   notch, one key) still gets the whole gesture. None with calm (no squash) or reduced motion.
   One state per lens: the columns under a group's lens share it. Settings are read once, when a squeeze starts. */
const lensStates = new WeakMap<HTMLElement, LensState>();
const lensState = (lens: HTMLElement) => {
  let st = lensStates.get(lens);
  if (!st) lensStates.set(lens, (st = newLensState()));
  return st;
};
const HOLD = 400, MIN_HOLD = 110, KNOCK_GAP = 55;           /* ms: let go at the latest this long after the rows stop (it lets go when the wheel
                                                              lands, see letGo); a short turn holds at least this long; knocks at most this often */
/* read the settings when a squeeze starts; false when there is to be none */
const arm = (lens: HTMLElement, st: LensState) => {
  if (prefersReducedMotion(lens)) return false;
  const m = motionFor(lens); if (m.squash <= 0) return false;
  st.h = lens.offsetHeight || 36; st.depth = st.h * m.squash * 1.5;   /* lively ≈ 7.5 px, playful ≈ 12 px */
  st.pw = (2 * Math.PI) / m.pop.response; st.pz = m.pop.damping;
  return true;
};
const tickLens = (lens: HTMLElement, st: LensState, now: number) => {
  if (!lens.isConnected) { st.raf = 0; return; }
  advanceLens(st, now);
  const held = st.held;
  if (!held && Math.abs(st.top.x) + Math.abs(st.bot.x) < 0.04 && Math.abs(st.top.v) + Math.abs(st.bot.v) < 1) {
    st.top.x = st.top.v = st.bot.x = st.bot.v = 0; st.dir = 0; st.raf = 0; st.css = ''; lens.style.transform = ''; return;
  }
  const h = st.h, a = Math.max(-h * 0.3, Math.min(h * 0.6, st.top.x)), c = Math.max(-h * 0.3, Math.min(h * 0.6, st.bot.x));
  const sy = (h - a - c) / h, sx = 1 + 0.12 * (a + c) / h;   /* a squeezed lens widens a little (volume) */
  const css = `translateY(${((a - c) / 2).toFixed(2)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  if (css !== st.css) { st.css = css; lens.style.transform = css; }   /* held still: no write, no style work */
  st.raf = requestAnimationFrame((t) => tickLens(lens, st, t));
};
const wake = (lens: HTMLElement, st: LensState) => { if (!st.raf) { st.t = performance.now(); st.raf = requestAnimationFrame((t) => tickLens(lens, st, t)); } };
/* the rows moved under a hand, travelling `dir` (+1 up the screen, -1 down; 0: the settling spring) */
const turning = (lens: HTMLElement, dir: number) => {
  const st = lensState(lens), now = performance.now();
  if (st.raf) advanceLens(st, now);   /* the edges up to now, before this turn pushes them */
  const live = st.held && now < st.until;
  if (!dir && (!live || st.released)) return;   /* the settling pull only keeps a squeeze going, never starts or revives one */
  if (!live) { if (!arm(lens, st)) return; st.since = now; }
  if (dir) st.released = false;
  if (dir && dir !== st.dir) {   /* turned the other way: the old edge lets go, the other one squeezes */
    if (st.dir && st.held) (st.dir > 0 ? st.bot : st.top).v -= st.depth * 6;   /* (one let go already has had its kick) */
    st.dir = dir;
  }
  if (!st.dir) return;
  st.held = true; st.until = Math.max(now + HOLD, st.since + MIN_HOLD);
  wake(lens, st);
};
/* a row crossed the lens: knock the squeezed edge a little further in */
const knock = (lens: HTMLElement) => {
  const st = lensStates.get(lens), now = performance.now();
  if (st?.raf) advanceLens(st, now);   /* up to now: a let-go due before this knock comes first */
  if (!st || !st.held || !st.dir || now - st.lastKnock < KNOCK_GAP) return;
  st.lastKnock = now;
  (st.dir > 0 ? st.bot : st.top).v += st.depth * SQUEEZE_W * 1.1;
  wake(lens, st);
};
/* the row reached the lens: let go now rather than after the hold */
const letGo = (lens: HTMLElement) => {
  const st = lensStates.get(lens);
  if (st?.raf) advanceLens(st, performance.now());   /* a squeeze already let go is not taken up again */
  if (st && st.held && !st.released) { st.released = true; st.until = Math.max(performance.now() + 40, st.since + MIN_HOLD); wake(lens, st); }
};

/* the same rows: each value, and whether it can be chosen */
const sameRows = <T,>(a: readonly WheelOption<T>[], b: readonly WheelOption<T>[]) => a === b || (a.length === b.length && a.every((o, i) => Object.is(o.value, b[i].value) && !o.disabled === !b[i].disabled));

/* no value: one of an app's rows may be undefined or null */
const NONE = /* @__PURE__ */ Symbol();

export const Wheel = /* @__PURE__ */ forwardRef(function Wheel<T>({ options, value, defaultValue, onChange, 'aria-label': label, pageStep = 5, align = 'center', onCommit, disabled: ownDisabled, id, className, style, onKeyDown, ...rest }: WheelProps<T>, ref: Ref<HTMLDivElement>) {
  const [v, setV] = useControllable<T | undefined>(value, defaultValue ?? options.find((o) => !o.disabled)?.value, onChange as (x: T | undefined) => void);
  const found = options.findIndex((o) => Object.is(o.value, v));
  const idx = found < 0 ? 0 : found;
  const sc = useRef<HTMLDivElement>(null);
  const scRef = useMemo(() => mergeRefs(ref, sc), [ref]);
  const group = useContext(GroupContext), grouped = group !== null;
  const disabled = Boolean(ownDisabled || group?.disabled);
  const isOff = useLatest(disabled), beside = useContext(WheelBesideCtx);
  const [live, setLive] = useState(idx);
  /* counts the turns that ended on a row other than the value drawn last: the effect that reads it runs once the
     app has answered */
  const [asked, ask] = useState(0);
  const s = useRef({ timer: 0, raf: 0, dragging: false, user: false, mounted: false, typed: '', typedAt: 0, target: -1, dragged: 0, waits: 0, anim: null as (() => void) | null, hand: false, touching: false, lastAt: -1, prevTop: 0, wrote: NaN, yields: false, looseAt: -1, looseDir: 0, wheelAt: -1, wheelDir: 0, wroteAt: -1, scrollH: 0,
    speed: 0,   /* the speed of the spring under way, px/s */
    h: 0, fade: 0.3, fadeAt: -1e9, lens: null as HTMLElement | null, aim: undefined as T | undefined, aimFrom: undefined as T | undefined, near: false, away: false,
    /* the value the spring under way has already told (a key's, told as it was pressed), or none: kept as the value, not
       as a mark, as its row may come to hold another */
    told: NONE as T | typeof NONE,
    /* the spring under way goes to a row chosen (a click's, a release's, a settled scroll's) and not told yet; one that
       follows the value is no choice */
    pick: false,
    /* the spring under way goes back to the value's row (back, below): it rests there, whatever the row */
    home: false,
    /* lets go of a mouse's drag under way */
    drop: null as (() => void) | null }).current;
  const opts = useLatest(options);
  /* what the spinbutton reads as its value: the whole number each row shows (10 o'clock is 10, 1월 is 1, 2026년 is
     2026, −5 is −5), when every row starts with one and they only rise or only fall down the column; else (오전 /
     오후, 1.5, 1,000, a 12-hour clock's 12, 1 … 11) the row's place, with the row's text as the value text */
  const nums = useMemo(() => {
    const n = options.map((o) => { const m = /^\s*([-−]?)(\d+)(?![\d.,])/.exec(o.label); return m ? (m[1] ? -1 : 1) * +m[2] : NaN; });
    const rise = n.every((x, i) => i === 0 || x > n[i - 1]), fall = n.every((x, i) => i === 0 || x < n[i - 1]);
    return n.length > 0 && n.every(Number.isSafeInteger) && (rise || fall) ? n : null;
  }, [options]);
  /* which way down the column the value grows: 1 (00 to 59, a row's place), or -1 for numbers that fall (2026, 2025 …) */
  const order = nums && nums.length > 1 && nums[1] < nums[0] ? -1 : 1;
  const cur = useLatest(v), at = useLatest(idx);
  const set = useLatest(setV);

  /* the row height, measured on mount and whenever the column resizes (not per frame) */
  const measure = () => sc.current?.firstElementChild instanceof HTMLElement ? (sc.current.firstElementChild as HTMLElement).offsetHeight || 36 : 36;
  const rowH = () => s.h || (s.h = measure());
  const clamp = (i: number) => Math.max(0, Math.min(opts.current.length - 1, i));
  /* the nearest row that can be chosen (disabled rows are passed over) */
  const enabled = (i: number, dir = 0) => {
    const o = opts.current;
    if (!o[i]?.disabled) return i;
    for (let k = 1; k < o.length; k++) {
      if (dir >= 0 && i + k < o.length && !o[i + k].disabled) return i + k;
      if (dir <= 0 && i - k >= 0 && !o[i - k].disabled) return i - k;
    }
    return i;
  };

  /* rows recede with their distance from the band: smaller and fainter. Drawn on the row's label, never the row: a
     transformed row moves its own snap area, and a smooth scroll would stop short */
  const paint = () => {
    const el = sc.current; if (!el) return;
    /* clamped: Safari reports scrollTop past either end while an elastic bounce runs, which would shrink the end rows */
    const h = rowH(), mid = Math.max(0, Math.min(el.children.length - 1, el.scrollTop / h));
    /* higher contrast: rows away from the band fade much less, so every visible row keeps readable contrast */
    const now = performance.now();
    if (now - s.fadeAt > 500) { s.fade = highContrastAt(el) ? 0.16 : 0.3; s.fadeAt = now; }   /* looked up now and then, not per frame */
    const fade = s.fade;
    const from = Math.max(0, Math.floor(mid) - 4), to = Math.min(el.children.length - 1, Math.ceil(mid) + 4);
    for (let i = from; i <= to; i++) {
      const row = el.children[i].firstElementChild as HTMLElement, a = Math.abs(i - mid), k = Math.min(a, 2.5);
      const near = Math.max(0, 1 - a);   /* the row in the lens is magnified, easing in over the last row of travel */
      row.style.transform = `scale(${(1 - 0.085 * k + 0.14 * near * near).toFixed(4)})`;
      row.style.opacity = (1 - fade * k).toFixed(3);
    }
    ratchet(mid);
  };
  /* a row crossing the lens under a hand knocks it */
  const ratchet = (mid: number) => {
    const at = Math.round(mid);
    if (at === s.lastAt || Math.abs(mid - at) > 0.42) return;   /* ±0.08 row past the midpoint: no chatter on it */
    s.lastAt = at;
    const lens = lensOf(); if (lens && s.mounted && s.hand) knock(lens);
  };
  /* the spring that pulls a row into the lens (rather than the browser's scroll snap): the personality's snappy
     spring, so it overshoots a touch with lively and playful and not at all with calm or reduced motion */
  const stop = () => { s.anim?.(); s.anim = null; s.home = false; };
  /* the lens this column turns under (the group's, or a lone wheel's own) */
  const lensOf = () => {
    if (s.lens?.isConnected) return s.lens;
    return (s.lens = (sc.current?.closest('.sg-wheels') ?? sc.current?.parentElement)?.querySelector<HTMLElement>(':scope > .sg-wheels__lens') ?? null);
  };
  /* `yields`: a spring that settles what a hand left (a mouse wheel's or a finger's scroll), which gives way if the
     browser goes on scrolling (onScroll); any other (a key's, a click's, a drag's, a new value's) holds its row */
  const go = (i: number, smooth: boolean, yields = false, told: T | typeof NONE = NONE, pick = false, home = false) => {
    const el = sc.current; if (!el) return;
    /* a spring under way for a key or a choice, sent on by the next: it keeps its speed, so quick presses turn the column
       smoothly instead of stopping it at each (#610 R-121). Not one that settles a hand's scroll */
    const held = s.anim && !s.yields && !yields ? s.speed : 0;
    /* a spring swinging past the first or the last row moves nothing to be seen: from rest there */
    const v0 = (held < 0 && el.scrollTop <= 0.5) || (held > 0 && el.scrollTop >= el.scrollHeight - el.clientHeight - 0.5) ? 0 : held;
    s.target = i; s.aim = opts.current[i]?.value; s.aimFrom = cur.current; s.told = told; s.pick = pick; s.near = false; stop(); s.home = home; s.yields = yields;
    if (!yields) s.wheelAt = -1;   /* a key's, a click's or a new value's: a late scroll is no longer the last wheel's */
    const top = i * rowH();
    if (!smooth || prefersReducedMotion(el)) { el.scrollTop = top; s.wrote = top; s.wroteAt = performance.now(); paint(); if (smooth) land(i); return; }
    const sp = new Spring(el.scrollTop, 'snappy', el); sp.target = top; sp.velocity = s.speed = v0; s.wrote = el.scrollTop;
    let arrived = false;
    s.anim = loop((dt) => {
      sp.step(dt); s.speed = sp.velocity; el.scrollTop = sp.value; s.wrote = el.scrollTop; paint();
      /* the row reaches the lens (its spring may still swing a touch past and back): the lens pops now, with that
         swing, not after the spring's tail — a click or a key then feels as quick as a turn of the wheel */
      if (!arrived && Math.abs(sp.value - top) < rowH() * 0.2) { arrived = true; if (s.hand) { const lens = lensOf(); if (lens) letGo(lens); } }
      /* landed once it is in place to the eye (the spring's sub-pixel tail would hold the value and the lens back) */
      if (Math.abs(sp.value - top) > 0.5 || Math.abs(sp.velocity) > 12) return;
      el.scrollTop = top; s.wrote = top; s.wroteAt = performance.now(); paint(); s.anim = null; land(i);
      return false;
    });
  };
  /* the spring under way sent on to row i (its row has moved, the rows have another height): still the same choice */
  const again = (i: number) => go(i, true, s.yields, s.told, s.pick, s.home);
  /* to a row just chosen, told as it lands */
  const choose = (i: number, yields = false) => go(i, true, yields, NONE, true);
  /* where a spring heading for row i may rest: row i, or, when it cannot be chosen (made so while the spring was on
     its way: the list the same length, the value the same), the nearest that can. The value's own row is its place,
     even one the app has made unchoosable, and with no row left to choose it is row i. So it is on the way back to the
     value, and on a disabled wheel, which goes only where it is sent */
  const resting = (i: number) => { const o = opts.current[i]; return isOff.current || s.home || !o?.disabled || Object.is(o.value, cur.current) ? i : enabled(i); };
  /* arrived on row i: report it, unless it cannot be chosen (it goes on to one that can; with none left the column
     rests there, choosing nothing); a hand-turned wheel lets the lens go */
  const land = (i: number) => {
    /* disabled on the way: chosen by nobody (a row told already is the app's to answer, below) */
    const now = opts.current[i]?.value;
    if (isOff.current && !s.home && !Object.is(now, cur.current) && !Object.is(now, s.told)) { back(); return; }
    const to = resting(i);
    if (to !== i) { again(to); return; }   /* as the spring it takes over from: one that settles a hand's scroll still gives way to it */
    s.target = -1;
    const o = opts.current[i];
    /* a key's was told as it was pressed: another column may have moved the value on since */
    const told = !!o && Object.is(o.value, s.told), home = s.home;
    s.told = NONE; s.home = false;   /* before the app hears of it: its answer may already send the wheel back */
    if (o && !home && !Object.is(o.value, cur.current)) {
      if (!told && !o.disabled) set.current(o.value);
      if (told || !o.disabled) ask((n) => n + 1);
    }
    if (s.hand) { const lens = lensOf(); if (lens) letGo(lens); }
    s.hand = false;
  };
  /* a turn cut short (the wheel disabled or hidden, a row the app refused): everything of the hand's is let go, and nothing
     it was heading for is told */
  const forget = () => {
    clearTimeout(s.timer); stop();
    s.dragging = s.user = s.touching = s.pick = s.near = false; s.target = s.wheelAt = s.looseAt = -1; s.told = NONE;
    if (s.hand) { const lens = lensOf(); if (lens) letGo(lens); }
    s.hand = false;
  };
  /* to the value's row (the first, for a value of none): arriving there tells nothing */
  const back = () => { forget(); const i = at.current; go(i, true, false, NONE, false, true); setLive(i); };
  /* with no box (an app's other tab is shown) its scroll position reads 0, which is no row it was turned to. What a hand
     left waits until it is shown again (the resize observer below) */
  const hidden = (el: HTMLElement) => !boxed(el);
  /* the wheel came to rest (no scrolling for a moment, or scrollend): pull the nearest choosable row into the lens */
  const settle = () => {
    clearTimeout(s.timer);
    const el = sc.current; if (!el || s.dragging || s.touching || s.anim || hidden(el)) return;
    const top = el.scrollTop, raw = clamp(Math.round(top / rowH())), i = enabled(raw);
    /* on the value's row (the first, for a value of none), where no hand put it: the scroll of the wheel's own write, no
       choice, nor a reason to leave a row that cannot be chosen */
    if (!s.user && !s.hand && raw === at.current && Math.abs(top - raw * rowH()) <= 0.5) return;
    s.user = false;
    if (i !== raw || Math.abs(top - i * rowH()) > 0.5) { choose(i, true); s.near = !!s.anim; } else { s.told = NONE; land(i); }
  };
  /* a picker about to take what the wheels show (wheel-shared.ts): a row on its way to the lens (a click's, a key's,
     a settling spring's) lands now, and a column a hand turned and let go settles on its nearest row at once. Nothing
     while a finger or a mouse still holds it: what it shows is not chosen yet */
  const flushes = useContext(WheelFlush);
  useEffect(() => {
    if (!flushes) return;
    const flush = () => {
      const el = sc.current; if (!el || s.dragging || s.touching) return;
      clearTimeout(s.timer);
      /* a spring settling a hand's scroll, and the column not where it last put it: the browser has scrolled on (a
         trackpad's momentum), the scroll event still to come. The row it is at now, not the one the spring was going
         to; not once the spring was sent on to another row, its place then no longer the hand's */
      const away = hidden(el), on = s.anim && s.near && !away && Math.abs(el.scrollTop - s.wrote) > 0.01;
      const held = !!s.anim && s.target >= 0 && !on;
      const at = held ? s.target : !away && (on || s.user || s.hand) ? enabled(clamp(Math.round(el.scrollTop / rowH()))) : -1;
      if (at < 0) return;
      const i = resting(at), home = held && s.home;
      stop(); s.home = home; s.user = false;
      el.scrollTop = i * rowH(); s.wrote = el.scrollTop; s.wroteAt = performance.now(); paint();
      if (!held) s.told = NONE;   /* the hand's row, not the spring's */
      land(i);
    };
    flushes.add(flush);
    return () => { flushes.delete(flush); };
  }, [flushes]);

  useIsoLayoutEffect(() => {
    const el = sc.current; if (!el) return;
    s.scrollH = el.scrollHeight;
    const onScroll = () => {
      if (hidden(el)) return;
      setLive(clamp(Math.round(el.scrollTop / rowH())));
      /* a settling spring, and a scroll that is not its own: the browser is still playing what the hand did (on a slow
         device it can draw nothing for longer than the 140 ms below, so the wheel began settling in a pause), and the
         spring would pull the column back a row or two. The hand is still turning: the spring stops, before the lens is
         told which way the column moves, and the wheel settles again once the scroll ends */
      const theirs = !!s.anim && s.yields && Math.abs(el.scrollTop - s.wrote) > 1;
      /* the hand's direction (not the settling spring's, which may pull back the other way): from where the spring last
         put it, when the browser takes over from the spring */
      const d = el.scrollTop - (theirs ? s.wrote : s.prevTop); s.prevTop = el.scrollTop;
      /* one of ours: the scroll of a write made just now (a write left from long ago is not: the hand may scroll back
         to the same place) */
      const mine = Math.abs(el.scrollTop - s.wrote) <= 1 && performance.now() - s.wroteAt < 200;
      /* seen away from it, a write is spent: coming back there is the hand's */
      if (!s.anim && !mine) s.wrote = NaN;
      /* the browser clamping after the content changed (fewer rows), which no hand did */
      const clamped = el.scrollHeight !== s.scrollH; s.scrollH = el.scrollHeight;
      const free = !s.hand && !s.dragging && !s.anim && !mine && !clamped && Math.abs(d) > 0.3;
      /* the other order, late: a wheel event heard, the wheel settled 140 ms on with nothing scrolled, and its scroll
         comes now (a busy main thread can take longer than that). It is still that turn, once */
      if (free && Math.sign(d) === s.wheelDir && performance.now() - s.wheelAt < 500) { s.hand = true; s.user = true; s.wheelAt = -1; }
      /* a scroll nobody has claimed: the wheel event that caused it may come after it (Firefox scrolls a passive wheel
         on the compositor, and a busy main thread hears the scroll first) */
      else if (free) { s.looseAt = performance.now(); s.looseDir = Math.sign(d); }
      if (theirs) { stop(); s.hand = true; }
      if (s.hand && Math.abs(d) > 0.3) { const lens = lensOf(); if (lens) turning(lens, s.anim ? 0 : Math.sign(d)); }
      if (s.anim) return;   /* our own spring: it paints and lands by itself */
      cancelAnimationFrame(s.raf); s.raf = requestAnimationFrame(paint);
      clearTimeout(s.timer); s.timer = window.setTimeout(settle, 140);
    };
    const onEnd = () => { if (!s.anim) settle(); };
    /* a hand on the wheel takes it from the spring. Settle soon after in any case: a finger that rests and lifts
       scrolls nothing, and the wheel must not stay "in hand" (it would stop following its value) */
    const later = () => { clearTimeout(s.timer); s.timer = window.setTimeout(settle, 140); };
    /* (a disabled wheel hears its events too, and scrolls for none) */
    const user = () => { s.user = true; s.hand = true; stop(); later(); };
    /* a wheel pushed on at an end scrolls nothing: the turn is over (land now — a trackpad's momentum may keep sending
       events for a second), and it takes nothing from a spring */
    const onWheel = (e: WheelEvent) => {
      if (isOff.current) return;
      const dir = Math.sign(e.deltaY);
      /* at the end and not just moved there (a browser may apply the scroll before this event: one notch on a
         two-row column already sits at its end) */
      const atEnd = (dir < 0 && el.scrollTop <= 0.5) || (dir > 0 && el.scrollTop >= el.scrollHeight - el.clientHeight - 0.5);
      /* this wheel's own scroll, heard first (above): it is a turn that has already reached the end, so the lens is
         told which way now, as no scroll will follow */
      const heard = !s.hand && s.looseDir === dir && performance.now() - s.looseAt < 250;
      s.looseAt = -1;
      if (atEnd && !heard && Math.abs(el.scrollTop - s.prevTop) < 0.5) {
        if (s.hand && !s.dragging && !s.anim) settle();
        return;
      }
      user();
      /* its scroll already heard: nothing late to wait for */
      if (heard) { s.wheelAt = -1; const lens = lensOf(); if (lens) turning(lens, dir); } else { s.wheelAt = performance.now(); s.wheelDir = dir; }
    };
    const touchStart = () => { if (isOff.current) return; s.touching = true; s.wheelAt = -1; user(); };
    const touchEnd = () => { if (!s.touching) return; s.touching = false; later(); };
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('scrollend', onEnd);
    el.addEventListener('wheel', onWheel, { passive: true });
    el.addEventListener('touchstart', touchStart, { passive: true });
    el.addEventListener('touchend', touchEnd, { passive: true });
    el.addEventListener('touchcancel', touchEnd, { passive: true });
    /* a mouse drags the column (touch and trackpads scroll it natively) */
    let top0 = 0;
    const off = drag(el, {
      axis: 'y', threshold: 3,
      start: (i) => i.event.pointerType === 'mouse' && !isOff.current ? (top0 = el.scrollTop, undefined) : false,
      move: (i) => { if (!s.dragging) { s.dragging = true; s.user = true; s.hand = true; s.wheelAt = -1; stop(); if (Math.abs(el.scrollTop - top0) > 0.5) top0 = el.scrollTop + 3 * Math.sign(i.dy); /* a spring moved it since the press: from where it is now, less the threshold */ } el.scrollTop = top0 - i.dy; },
      end: (i) => {
        if (!s.dragging) return;
        if (hidden(el)) { forget(); return; }   /* let go while an app's own tab hides it: shown again, it is placed on its value */
        s.dragging = false;
        s.dragged = performance.now();   /* the click that ends a drag lands on the row it grabbed: not a choice */
        s.user = false;   /* the release spring takes the column: the value and the list are followed again */
        const h = rowH(), target = clamp(Math.round((el.scrollTop - i.vy * 0.2) / h)), dir = -Math.sign(i.vy);
        /* a row that cannot be chosen is passed over, the way the column was flung; with none left that way (a
           DatePicker's months past its max), it turns back to the nearest one the opposite way, as a key does */
        let to = enabled(target, dir);
        if (opts.current[to]?.disabled) to = enabled(target, -dir);
        choose(to);
      },
    });
    s.drop = off.cancel;
    /* hidden (Suspense) as well as removed: the release will not be heard, so what the hand was doing is forgotten, and
       shown again the wheel is placed on its value at once, as on first show */
    return () => { s.drop = null; off(); forget(); s.mounted = false; el.removeEventListener('scroll', onScroll); el.removeEventListener('scrollend', onEnd); el.removeEventListener('wheel', onWheel); el.removeEventListener('touchstart', touchStart); el.removeEventListener('touchend', touchEnd); el.removeEventListener('touchcancel', touchEnd); cancelAnimationFrame(s.raf); clearTimeout(s.timer); };
  }, []);

  /* the list as it last differed: an app often gives the same rows in a new array */
  const kept = useRef(options), rows = sameRows(kept.current, options) ? kept.current : options;
  useIsoLayoutEffect(() => { kept.current = rows; }, [rows]);
  const was = useRef({ n: options.length, idx }), seen = useRef(beside);
  /* the value (or the list, of the same length too: R-295) changed from outside: bring the row to the band — at once on first show */
  useIsoLayoutEffect(() => {
    /* as many rows as before, the value on the same one */
    const as = was.current.n === options.length && was.current.idx === idx; was.current = { n: options.length, idx };
    const last = seen.current, fresh = !!beside && !!last && beside.from !== last.from;
    const el = sc.current; if (!el || s.dragging || s.user) return;
    const target = idx * rowH();
    /* a spring on its way, its target kept by value as well as by row: the list may have changed under it (an off-step
       minute's row dropped once a key moved past it, rows added by a day's bounds) */
    const running = !!s.anim && s.target >= 0;
    /* moved by the column beside it (a bound the new hour brings), not by the app: a row clicked meanwhile is still the
       reader's choice, so the spring goes on as if it had set out from this value. Not a row already taken (a key's),
       nor a value followed: the other column moved on from that; nor one that can no longer be chosen: the value
       stands */
    const turned = running && !fresh && !!beside && beside.turns !== last?.turns;
    const stands = turned && s.pick && opts.current.some((x) => Object.is(x.value, s.aim) && !x.disabled);
    if (stands) s.aimFrom = v;
    if (running && s.home) { if (idx !== s.target) again(idx); else paint(); }   /* on its way back: to the value's row, wherever that is now */
    else if (running && !Object.is(v, s.aim) && (fresh || (turned && !stands))) go(idx, true);
    else if (running && Object.is(v, s.aim)) {
      /* the value caught up with it (a key's, taken): it follows the value to its row, wherever the list puts it (and
         even a row the app has just made unchoosable); a later change of the value is a new one */
      s.aimFrom = v; s.told = v as T; s.pick = false;
      if (idx !== s.target) again(idx); else paint();
    } else if (running && Object.is(v, s.aimFrom) && as && Object.is(opts.current[s.target]?.value, s.aim)) {
      /* its row is where it was: it goes on, and one that can no longer be chosen is left on arrival (land). What the wheel reads meanwhile is the row it shows */
      paint();
      return;
    } else if (running && Object.is(v, s.aimFrom)) {
      /* the value as it was when the spring set out (a click not yet landed, the list changed by another column): it
         goes on to its own value, where that row is now; that row gone or disabled, to the value's. No row left to
         choose: it goes back to the value's row, choosing nothing */
      const own = opts.current.findIndex((x) => Object.is(x.value, s.aim) && !x.disabled), to = own >= 0 ? own : enabled(idx);
      if (own < 0) s.pick = false;   /* the row chosen is gone: the one it goes to instead is nobody's choice */
      if (opts.current[to]?.disabled) go(idx, true, s.yields);
      else {
        if (to !== s.target) again(to); else paint();
        /* still on its own way: the wheel reads the row it shows */
        if (own >= 0) { setLive(clamp(Math.round(el.scrollTop / rowH()))); return; }
      }
    }
    /* the value changed: its row, unless already on its way there (keys, a click). A spring heading elsewhere turns even
       from where it set out (a key's, the row it aimed at now another value's) */
    else if (s.target !== idx && (running || Math.abs(el.scrollTop - target) > 1)) go(idx, s.mounted);
    else paint();
    setLive(idx);
    s.mounted = true;
  }, [idx, rows, beside?.from]);
  useIsoLayoutEffect(() => { seen.current = beside; });
  /* the wheel landed on a row that was not the value then, and the app has answered (its state set in onChange is in this
     same commit): a value still on another row was not taken, so the wheel goes back to it. Taken later, it is followed
     then, as any new value */
  useIsoLayoutEffect(() => {
    const el = sc.current; if (!asked || !el || s.dragging || s.user || s.anim || hidden(el)) return;
    if (Math.abs(el.scrollTop - idx * rowH()) > 1) back();
  }, [asked]);
  /* disabled in the middle of a turn (a drag, a scroll, a click on its way): the turn is dropped */
  useIsoLayoutEffect(() => {
    if (!disabled || !s.mounted) return;
    /* on its way to a row nobody has told the app of: a click's, or one that took a gone row's place */
    const untold = !!s.anim && s.target !== idx && !Object.is(opts.current[s.target]?.value, s.told);
    if (s.dragging || s.user || s.touching || untold) back();
    s.drop?.();   /* the press too, one that has not moved yet included (after back(), so that it chooses nothing) */
  }, [disabled]);
  /* the contrast changed (the theme's, or the system's) while the wheel is still: its rows fade by the new one at
     once */
  const themeName = useTheme().name;
  useIsoLayoutEffect(() => {
    const again = () => { s.fadeAt = -Infinity; paint(); };
    again();
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-contrast: more)') : null;
    mq?.addEventListener?.('change', again);
    return () => mq?.removeEventListener?.('change', again);
  }, [themeName]);
  /* fonts arriving or the column being shown (display: none → block) change the row height: place it again */
  useEffect(() => {
    const el = sc.current; if (!el || typeof ResizeObserver === 'undefined') return;
    /* only a real change of row height (an observer's first report, or a resize mid-scroll, must not jump it) */
    s.h = measure(); s.away = hidden(el);   /* mounted with no box: placed once it has one */
    const ro = new ResizeObserver(() => {
      if (hidden(el)) { s.away = true; return; }
      const h = measure(), back = s.away; s.away = false;
      if (h === s.h && !back) return; s.h = h;
      /* a spring on its way to a row heads for that row at the new height (its target was at the old one) */
      if (s.anim && s.target >= 0) { again(s.target); return; }
      if (!s.user && !s.dragging) { el.scrollTop = at.current * h; s.wrote = el.scrollTop; s.wroteAt = performance.now(); paint(); }
      /* shown again with a hand's turn not yet settled */
      else if (back) { clearTimeout(s.timer); s.timer = window.setTimeout(settle, 140); }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* to row i, or the nearest that can be chosen beyond it in `dir`; nothing at all (no motion) when there is none, or
     it is the row already there. The lens squeezes the way the rows actually travel */
  const step = (i: number, dir: number, from: number) => {
    let n = enabled(clamp(i), dir);
    /* a page past the last row that can be chosen stops on it (a DatePicker's months up to its max), never behind where
       it started: a key that raises the value does not lower it */
    if (opts.current[n]?.disabled) { n = enabled(clamp(i), -dir); if (dir && Math.sign(n - from) !== dir) return; }
    if (n === from || opts.current[n]?.disabled) return;
    s.hand = true; s.user = false;   /* the key takes the column from a hand's scroll not yet settled */
    /* the way the rows go from where they are now, not from where the last key sent them (a jump still under way);
       none when they are already there */
    const el = sc.current, travel = n - (el ? el.scrollTop / rowH() : from);
    { const lens = lensOf(); if (lens && Math.abs(travel) > 0.05) turning(lens, Math.sign(travel)); }
    go(n, true); setLive(n);
    /* told at once, not as the row lands; where it landed already (reduced motion), that told it */
    const o = opts.current[n]; if (s.target >= 0 && o && !Object.is(o.value, cur.current)) { s.told = o.value; set.current(o.value); }
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const k = e.key, at = s.target >= 0 ? s.target : idx;   /* from where it is heading: quick presses add up */
    /* as a spinbutton: Up and Page Up raise the value, Down and Page Down lower it, Home and End go to the lowest and the
       highest; in a column whose value grows downwards (minutes, 오전 then 오후), Up brings the next row up into the lens */
    const last = opts.current.length - 1;
    if (k === 'ArrowUp') step(at + order, order, at);
    else if (k === 'ArrowDown') step(at - order, -order, at);
    else if (k === 'PageUp') step(at + order * pageStep, order, at);
    else if (k === 'PageDown') step(at - order * pageStep, -order, at);
    else if (k === 'Home') step(order > 0 ? 0 : last, order, at);
    else if (k === 'End') step(order > 0 ? last : 0, -order, at);
    else if ((k === 'Enter' || k === ' ') && onCommit) onCommit();
    else if (k.length === 1 && /\S/.test(k) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      /* type-ahead: "1", "9", "8" → the first row starting with "198" */
      const now = performance.now();
      s.typed = (now - s.typedAt > 900 ? '' : s.typed) + k.toLowerCase(); s.typedAt = now;
      /* the row as written first; failing that, a row written with a leading zero ("07") by the number as said:
         "7" finds 07 on an hour or minute wheel, but 70 where there is one */
      const find = (f: (l: string) => string) => opts.current.findIndex((o) => !o.disabled && startsWithTyped(f(o.label.toLowerCase()), s.typed));
      let hit = find((l) => l);
      if (hit < 0) hit = find((l) => l.replace(/^0+(?=\d)/, ''));
      if (hit >= 0) step(hit, 0, at);
    } else return;
    e.preventDefault();
  };

  const row = Math.max(0, Math.min(live, options.length - 1)), shown = options[row];
  return (
    <div className={cx('sg-wheel', className)} style={style} data-align={align !== 'center' ? align : undefined} data-disabled={disabled || undefined}>
      {!grouped && <Lens />}
      <div ref={scRef} {...rest} id={id} className="sg-wheel__scroller" role="spinbutton" tabIndex={disabled ? -1 : 0} aria-label={label} aria-disabled={disabled || undefined}
        aria-valuenow={nums ? nums[row] : row} aria-valuemin={nums ? Math.min(...nums) : 0} aria-valuemax={nums ? Math.max(...nums) : options.length - 1} aria-valuetext={shown?.label} onKeyDown={chain(onKeyDown, onKey)}>
        {options.map((o, i) => (
          <div key={String(o.value)} className="sg-wheel__item" aria-hidden="true" data-disabled={o.disabled || undefined} data-at={i === live || undefined}
            onClick={() => {
              if (disabled || s.dragging || o.disabled || performance.now() - s.dragged <= 300) return;
              s.hand = true; s.user = false;   /* the click takes the column from a hand's scroll not yet settled */
              const lens = lensOf(), from = Math.round((sc.current?.scrollTop ?? 0) / rowH());
              if (lens && i !== from) turning(lens, Math.sign(i - from));
              choose(i);
            }}><span className="sg-wheel__label">{o.label}</span></div>
        ))}
      </div>
    </div>
  );
}) as <T>(p: WheelProps<T> & { ref?: Ref<HTMLDivElement> }) => ReactElement;

export type WheelGroupProps = Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'aria-disabled'> & {
  children: ReactNode;
  /** how many rows show (36 px each), the chosen one in the middle; an odd number keeps it centred */
  rows?: number;
  disabled?: boolean;
};
/** Columns side by side under one selection band (a time: hour · minute · period; a month and a year). */
export const WheelGroup = /* @__PURE__ */ forwardRef<HTMLDivElement, WheelGroupProps>(function WheelGroup({ children, rows = 5, disabled = false, className, style, ...rest }, ref) {
  const ctx = useMemo(() => ({ disabled }), [disabled]);
  return (
    <div ref={ref} {...rest} role="group" aria-disabled={disabled || undefined} data-disabled={disabled || undefined} className={cx('sg-wheels', className)} style={{ ...style, '--_rows': rows } as CSSProperties}>
      <Lens />
      <GroupContext.Provider value={ctx}>{children}</GroupContext.Provider>
    </div>
  );
});

/* ================================================================================================ Time */
type TimeWheelOptions = {
  /** the time as "HH:mm", 24-hour (controlled). Use with `onChange`. "9:05" and "09:05:30" are read as 09:05; a value
      that is not a time of day ("25:99") counts as none */
  value?: string | null; defaultValue?: string | null; onChange?: (value: string) => void;
  /** minutes between rows, counted from :00 of each hour (default 1; 5 is common for alarms and bookings); a whole number
      from 1 to 30 */
  minuteStep?: number;
  /** 12-hour clock with a period column; default: what the locale uses */
  hour12?: boolean;
  /** BCP 47 locale for the clock (12- or 24-hour, where the period goes) and the names read out (default: the ThemeProvider's
      `locale`, else 'en-US') */
  locale?: string;
  /** how many rows show (36 px each), the chosen one in the middle */
  rows?: number;
  /** Enter / Space on a column (a picker uses it to close) */
  onCommit?: () => void;
  /** shown, but the time cannot be changed (an alarm that is off) */
  disabled?: boolean;
  'aria-label'?: string;
};
export type TimeWheelProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'onChange' | 'defaultValue' | 'aria-disabled'> & TimeWheelOptions;

/* TimePicker's draft as it is now, read by the TimeWheel in its panel (internal, not exported) */
const TimeDraft = /* @__PURE__ */ createContext<(() => string | null) | null>(null);

/** Hour, minute (and period) wheels for a time of day. Shows `value`, or 09:00 until one is chosen. */
export const TimeWheel = /* @__PURE__ */ forwardRef<HTMLDivElement, TimeWheelProps>(function TimeWheel({ value, defaultValue = null, onChange, minuteStep = 1, hour12, locale: localeProp, rows = 5, onCommit, disabled, 'aria-label': label, className, ...rest }, ref) {
  const [v, setV] = useControllable<string | null>(value, defaultValue, onChange as (x: string | null) => void);
  const locale = useLocaleOf(localeProp), words = useMessages(locale);
  const L = useMemo(() => timeLocale(locale, hour12, words), [locale, hour12, words]);
  const t = parse(v) ?? { h: 9, m: 0 };
  const step = minuteStepOf(minuteStep);
  const hours = useMemo(() => (L.h12
    ? Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))
    : Array.from({ length: 24 }, (_, i) => ({ value: i, label: pad(i) }))), [L.h12]);
  const minutes = useMemo(() => {
    const list = Array.from({ length: Math.ceil(60 / step) }, (_, i) => i * step);
    if (!list.includes(t.m)) list.push(t.m), list.sort((a, b) => a - b);   /* a value off the step keeps its own row */
    return list.map((m) => ({ value: m, label: pad(m) }));
  }, [step, t.m]);
  const pm = t.h >= 12, h12v = ((t.h + 11) % 12) + 1;
  /* the time a column's change builds on: in a TimePicker, its draft as it is now (a quick Done lands every column in
     one event, each changing its own part); else the value as drawn */
  const draftOf = useContext(TimeDraft);
  const cur = () => (draftOf ? parse(draftOf()) ?? { h: 9, m: 0 } : t);
  const put = (h: number, m: number) => setV(toTimeString(h, m));
  const cols = [
    <Wheel key="h" aria-label={L.labels.hour} lang={fallbackLang(locale, isSupplied(words.time, 'hour'))} options={hours} value={L.h12 ? h12v : t.h} onCommit={onCommit} pageStep={3} align="end"
      onChange={(h) => { const c = cur(); put(L.h12 ? (h % 12) + (c.h >= 12 ? 12 : 0) : h, c.m); }} />,
    <Wheel key="m" aria-label={L.labels.minute} lang={fallbackLang(locale, isSupplied(words.time, 'minute'))} options={minutes} value={t.m} onCommit={onCommit} pageStep={Math.max(1, Math.round(15 / step))} align="start"
      onChange={(m) => put(cur().h, m)} />,
  ];
  if (L.h12) {
    const period = <Wheel key="p" aria-label={L.labels.period} options={[{ value: 0, label: L.periods[0] }, { value: 1, label: L.periods[1] }]} value={pm ? 1 : 0} onCommit={onCommit}
      onChange={(p) => { const c = cur(); put((c.h % 12) + (p ? 12 : 0), c.m); }} className="sg-wheel--period" />;
    if (L.periodFirst) cols.unshift(period); else cols.push(period);
  }
  /* the built-in name in a language other than the wheels' (English under 'ja-JP'): a hidden text of its own, marked
     with its language, names the group, so the wheels inside keep theirs */
  const nameId = `${useStableId('sg-timewheel')}-name`;
  const nameLang = label === undefined && rest['aria-labelledby'] === undefined ? fallbackLang(locale, isSupplied(words.time, 'choose')) : undefined;
  return (
    <WheelGroup ref={ref} {...rest} rows={rows} disabled={disabled} aria-label={nameLang ? undefined : label ?? L.labels.choose} aria-labelledby={nameLang ? nameId : rest['aria-labelledby']} className={cx('sg-timewheel', className)}>
      {nameLang && <span id={nameId} hidden lang={nameLang}>{L.labels.choose}</span>}
      {cols.flatMap((c, i) => (i && (c.key === 'm') ? [<span key="sep" className="sg-wheels__sep" aria-hidden="true">:</span>, c] : [c]))}
    </WheelGroup>
  );
});

export type TimePickerProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'type' | 'form' | 'name' | 'value' | 'defaultValue' | 'onChange' | 'placeholder' | 'aria-haspopup' | 'aria-expanded' | 'aria-labelledby' | 'aria-invalid'> & Omit<TimeWheelOptions, 'rows' | 'onCommit' | 'aria-label'> & {
  placeholder?: ReactNode;
  /** the visible label above the field; it names the field's button, with the value */
  label?: ReactNode; helperText?: ReactNode; error?: ReactNode | boolean;
  /** the field's accessible name. With `label`, it takes the place of the name the label gives (the label stays
      visible) and must contain the label's text as a word (WCAG 2.5.3): label "B", aria-label "Call to compare (B)";
      the label's text is best at the start. It also names the open panel. Without `label` or `aria-label`, the name is
      "Choose a time" ("시간 선택" in Korean). The field's button is named by the name, then the time or the placeholder it
      shows; with neither `label` nor `aria-label`, nothing chosen and no `placeholder`, by the placeholder alone
      ("Choose a time") */
  'aria-label'?: string;
  /** the language of `label` and `aria-label` when they are not in the picker's language: words a user or an agent
      wrote, such as a label in Korean on a page in English. Set as `lang` on the label, on the name read from them and
      on the open panel when they name it; the panel's own words (the wheels', the buttons') keep the picker's language. Left out, they
      are read in the picker's language, like everything else in it. A BCP 47 tag, such as 'ko' */
  labelLang?: string;
  disabled?: boolean;
  /** shows a Clear button when the panel opens with a value (default false). Pressing it empties the field (a
      controlled one: see `onClear`), closes the panel and calls `onClear`; it is unavailable if the value goes while
      the panel is open. A `required` field can be cleared too, and shows `requiredMessage` when its form is submitted */
  clearable?: boolean;
  /** called when Clear is pressed (`onChange` is not: it only receives chosen values). An uncontrolled field empties
      itself; for a controlled one, set `value` to null here */
  onClear?: () => void;
  /** submits HH:mm with forms */
  name?: string;
  /** the form will not submit while no time is chosen (a draft on the wheels that was not taken does not count):
      the field then shows `requiredMessage` as its error, until one is chosen or the form is reset */
  required?: boolean;
  /** what a required field left empty says when its form is submitted (default "Choose a time"; "시간을 선택하세요"
      in Korean, from the field's locale) */
  requiredMessage?: string;
  /** the id of the form it belongs to (it submits, validates and resets with it), for a field outside its `<form>`
      (the HTML `form` attribute; default: the form it is in) */
  form?: string;
  /** the time the wheels open on while there is no value yet (default: now, rounded up to minuteStep) */
  openTo?: string;
  placement?: Placement;
  /** how the panel opens: 'popover' beside the field, 'sheet' from the bottom of the screen (a modal Sheet with Cancel
      and Done), or 'auto' (default): a sheet on a narrow touch screen (under 600 px), a popover elsewhere and for a
      field already inside a Sheet, Dialog or Drawer. Decided as it opens. Escape, a swipe or a tap outside closes the
      sheet and drops the change (leaving the popover takes it); `placement` applies only to the popover */
  presentation?: 'auto' | 'popover' | 'sheet';
  /** the id of the field's button */
  id?: string;
  /** class for the field around the button (the button takes the ref and the other attributes) */
  className?: string;
  /** style for the field around the button */
  style?: CSSProperties;
};

const ClockIcon = () => (
  <svg className="sg-select__chevrons" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
);

/* where the focus starts: the hour, also where the period comes first (오전 7:30): digits typed at once go to it */
const HOUR_STOP = '.sg-wheel:not(.sg-wheel--period) > [role="spinbutton"]';

/** A field that opens time wheels in an anchored panel, or in a sheet on a narrow touch screen (`presentation`). The
    wheels change a draft, shown in the field while the panel is open once a wheel has moved (an empty field keeps its placeholder until then); Done or Enter takes it (onChange
    fires once), Cancel or Escape drops the draft and keeps the time as it was (or none). Leaving the anchored panel otherwise (a
    click outside other than on the form's reset button, or Tab past its last stop or Shift+Tab before its first, as from a popover) takes the draft once a
    wheel has moved it, and drops one still where it opened: opening an empty field and clicking away leaves it empty.
    A tap outside the sheet or a swipe down drops the draft.
    Opening without a value starts the draft at `openTo` (or now); focus starts on the hour wheel, whatever side of it
    the locale puts the period. */
export const TimePicker = /* @__PURE__ */ forwardRef<HTMLButtonElement, TimePickerProps>(function TimePicker(
  { value, defaultValue = null, onChange, clearable, onClear, minuteStep = 1, hour12, locale: localeProp, placeholder, label, helperText, error: errorProp, disabled, name, required, requiredMessage, form, openTo, placement = 'bottom-start', presentation = 'auto', id, className, style, 'aria-label': ariaLabel, labelLang, 'aria-describedby': appDescribedBy, onClick, ...rest }, ref,
) {
  const [v, setV, resetV] = useResettable<string | null>(value, defaultValue, (x) => { if (x !== null) onChange?.(x); else onClear?.(); });
  /* as it is shown and sent: HH:mm, or none for a value that is not a time */
  const vt = parse(v), vs = vt && toTimeString(vt.h, vt.m);
  const [open, setOpen] = useState(false);
  /* the draft, in a ref so that a commit right after a wheel lands (in the same event) reads what it landed on; the
     state renders it */
  const draftNow = useRef<string | null>(null);
  const [draft, showDraft] = useState<string | null>(null);
  const setDraft = (d: string | null) => { draftNow.current = d; showDraft(d); };
  /* the wheels' flushes (wheel-shared.ts), one set for this picker's panel: Done, Enter and leaving land a wheel still
     on its way first */
  const flushes = useMemo<WheelFlushSet>(() => new Set(), []);
  const flush = () => { for (const f of [...flushes]) f(); };
  const readDraft = useMemo(() => () => draftNow.current, []);
  /* each opening gets wheels of its own: one reopened while the panel is still leaving does not carry a row the last
     opening dropped (a spring still on its way, which Done would land) */
  const [opening, setOpening] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const triggerRef = useMemo(() => mergeRefs(ref, trigger), [ref]);
  const auto = useStableId('sg-time');
  const fid = id ?? auto;
  const locale = useLocaleOf(localeProp), words = useMessages(locale);
  const L = useMemo(() => timeLocale(locale, hour12, words), [locale, hour12, words]);
  const lightRef = useGlassLight();
  /* the draft as it opened: leaving without moving a wheel is not a choice (an empty field stays empty) */
  const opened = useRef<string | null>(null);
  const commit = () => { flush(); const d = draftNow.current; if (d && d !== vs && !barred()) setV(d); setOpen(false); };
  const cancel = () => setOpen(false);
  const barred = useShutWhenDisabled(trigger, open, disabled, cancel);
  /* at once: a wheel still turning is not landed first, and the draft goes with the panel */
  const clear = () => { if (!barred()) setV(null); setOpen(false); };
  const canClear = !!clearable && !disabled && vt != null, offersClear = useOffersClear(open, canClear);
  const leave = () => { flush(); if (draftNow.current !== opened.current) commit(); else cancel(); };
  /* set below, from the form side: a press on the form's reset button (the reset drops the draft) */
  const pressingReset = useRef<() => boolean>(() => false);
  /* Escape cancels; a click outside or Tab out of the panel takes the draft once a wheel has moved it */
  const at = usePresentation(presentation);
  const { panel, mounted } = useAnchored(open && !at.sheet, trigger.current, placement, (r) => (r === 'escape' ? cancel() : pressingReset.current() ? undefined : leave()), (p) => {
    /* the hour, also where the period comes first (오전 7:30): digits typed at once go to it */
    (p.querySelector<HTMLElement>(HOUR_STOP) ?? p).focus({ preventScroll: true });
  }, { tab: 'edge' });
  /* the draft starts at the value, or at openTo / now (rounded up to the step) when there is none */
  const start = () => {
    let t = vt ?? parse(openTo);
    if (!t) { const m = nextRow(minuteStepOf(minuteStep)); t = { h: Math.floor(m / 60), m: m % 60 }; }
    opened.current = toTimeString(t.h, t.m);
    setDraft(opened.current);
    setOpening((n) => n + 1);
  };
  const { missing, nodes: formNodes, pressingReset: pressing } = useFormField({
    control: trigger, required, form, disabled, filled: vt != null, message: requiredMessage?.trim() || L.labels.required,
    /* the draft goes too, with the panel: a reset is not a choice */
    onReset: () => { resetV(); setOpen(false); },
  });
  pressingReset.current = pressing;
  /* the app's error first; else a required field left empty by a submit says so */
  const error = errorProp || missing;
  const invalid = Boolean(error);
  const help = typeof error === 'string' || (error && typeof error !== 'boolean') ? error : helperText;
  /* a button cannot say it is required (aria-required): its description does */
  const describedBy = cx(help ? `${fid}-help` : undefined, required ? `${fid}-req` : undefined) || undefined;
  /* the field shows the draft once a wheel has moved it: until then the value (or the placeholder), which is what a
     click outside or Tab away would leave */
  const t = parse(open && draft !== opened.current ? draft : v);
  const labelEl = useRef<HTMLSpanElement>(null), drawn = useLabelText(labelEl, label), inherited = useContext(LangCtx);
  /* a built-in word in a language other than the field's (English under 'ja-JP' where the app gave no word of its
     own) is marked with its language */
  const fb = (section: object, key: string) => fallbackLang(locale, isSupplied(section, key));
  const n = pickerName(fid, label, ariaLabel, L.labels.choose, t != null, placeholder, labelLang, localeProp, inherited, fb(words.time, 'choose'));
  const names = n.panel(drawn);
  const wheels = (mounted || at.sheet) && (
    <WheelFlush.Provider value={flushes}>
      <TimeDraft.Provider value={readDraft}>
        <TimeWheel key={opening} value={draft} onChange={setDraft} minuteStep={minuteStep} hour12={hour12} locale={locale} onCommit={commit} />
      </TimeDraft.Provider>
    </WheelFlush.Provider>
  );
  return (
    <>
      <div className={cx('sg-field', className)} style={style} lang={localeProp} data-invalid={invalid || undefined} data-disabled={disabled || undefined}>
        {label && <span ref={labelEl} id={n.labelId} className="sg-field__label" lang={labelLang}>{label}</span>}
        {n.own !== null && <span id={n.nameId} hidden lang={n.ownLang}>{n.own}</span>}
        <button ref={triggerRef} {...rest} id={fid} type="button" form={form} className="sg-select" disabled={disabled}
          aria-haspopup="dialog" aria-expanded={open} aria-labelledby={n.button}
          aria-invalid={invalid || undefined} aria-describedby={cx(describedBy, appDescribedBy) || undefined}
          onClick={chain(onClick, () => { if (open) leave(); else { at.decide(trigger.current, mounted); start(); setOpen(true); } })}>
          <span className="sg-select__value" id={n.valueId}>{t ? <span className="sg-time-value">{L.format(t.h, t.m)}</span> : <span className="sg-select__placeholder" lang={placeholder == null ? fb(words.time, 'placeholder') : undefined}>{placeholder ?? L.labels.placeholder}</span>}</span>
          <ClockIcon />
        </button>
        {help && <span id={`${fid}-help`} className="sg-field__help" lang={!errorProp && missing !== undefined && !requiredMessage?.trim() ? fb(words.time, 'required') : undefined}>{help}</span>}
        {required && <span id={`${fid}-req`} hidden lang={fb(words, 'required')}>{words.required}</span>}
      </div>
      {/* a disabled field submits nothing, as a disabled native control */}
      {name && <input type="hidden" name={name} form={form} value={vs ?? ''} disabled={disabled} />}
      {formNodes}
      {mounted && (
        <Portal className="sg-portal--passthrough sg-portal--anchored">
          <div ref={mergeRefs(panel, lightRef)} role="dialog" aria-modal="false" {...names.attrs} tabIndex={-1} className={cx('sg-timepicker-panel', glassClass('strong'))} onKeyDown={onPanelTab}>
            <div data-sg-content {...names.content}>
              {wheels}
              <div className="sg-timepicker-panel__actions">
                {offersClear && <PickerClear words={words} locale={locale} can={canClear} onClick={clear} />}
                <Button size="sm" variant="plain" onClick={cancel} lang={fb(words, 'cancel')}>{L.labels.cancel}</Button>
                <Button size="sm" variant="tinted" onClick={commit} lang={fb(words.time, 'done')}>{L.labels.done}</Button>
              </div>
            </div>
          </div>
        </Portal>
      )}
      {at.sheet && (
        <PickerSheet open={open} onCancel={cancel} onDone={commit} names={names} lang={localeProp} words={words} locale={locale} first={HOUR_STOP} at={at}>
          {wheels}
          {offersClear && <PickerClear row words={words} locale={locale} can={canClear} onClick={clear} />}
        </PickerSheet>
      )}
    </>
  );
});
