/* Calendar and DatePicker (0.2). The calendar is a WAI-ARIA date grid: arrows move a day / a week, Home / End
   the start / end of the week, PageUp / PageDown a month (with Shift, a year), Enter / Space choose. Changing the
   month slides the grid on the smooth spring (reduced motion: a short fade). Dates are local calendar days.
   The head shows the month and the year as two chips, in the order the locale writes them ("2026년 11월",
   "November 2026"). Each opens a grid in place of the days — twelve months, or every year from min to max in one
   scrolling grid (typing digits jumps: "198" → 1980) — that blooms from its chip; picking a year goes on to the
   months, picking a month back to the days. `monthPicker="wheel"` opens month and year wheels instead.
   RangeCalendar and DateRangePicker (0.4) choose a start and an end on the same grid: the days between are joined
   by one band whose head rides a spring: it follows the pointer while the end is chosen and runs a touch past the
   end when it is picked, which the end day then takes (stretch, then stick). */
import { forwardRef, memo, useCallback, useContext, useEffect, useInsertionEffect, useMemo, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { createContext } from './context';
import { Spring, animate, fade, loop, motionFor, prefersReducedMotion, type Placement, timing, deepActive, eventWithin, isFocused, shadowRootsOf } from '@satin-glass/core';
import { chain, cx, LangCtx, mergeRefs, pickerName, useLabelText, useControllable, useIsoLayoutEffect, useResettable, useStableId, useLatest } from './utils';
import { useFormField } from './form-field';
import { Portal, useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { IconButton } from './button';
import { useLimitPress } from './limit-press';
import { useShutWhenDisabled } from './fieldset';
import { PickerClear, useOffersClear } from './picker-clear';
import { Wheel, WheelGroup } from './wheel';
import { WheelBesideCtx } from './wheel-shared';
import { fallbackLang, isSupplied, useLocaleOf, useMessages } from './messages';
import { DATE_STOP, focusDate, onPanelTab, useAnchored } from './overlay-hooks';
import { PickerSheet, usePresentation } from './picker-sheet';
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from './icons';
import { toISODate } from './iso-date';
import { dateFormat } from './date-format';
import { play } from './waapi';
import { INERT } from './inert';
import { AHEAD, useMonthSwipe } from './calendar-swipe';
export { toISODate };

/* ---------------------------------------------------------------- date helpers (local days)
   A date is a local day: the helpers build it at local noon. Given an instant instead (new Date('…T00:00:00Z')), it
   falls on different days in different time zones, so a server and the browser hydrating its HTML disagree. */
const ymd = (d: Date) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
/* noon: immune to DST edges. setFullYear, not the constructor, which reads years 0–99 as 1900–1999 */
const day = (y: number, m: number, d: number) => { const t = new Date(2000, 0, 1, 12); t.setFullYear(y, m, d); return t; };
const addDays = (d: Date, n: number) => day(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => {
  const t = day(d.getFullYear(), d.getMonth() + n, 1);
  const last = day(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return day(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last));
};
const monthKey = (d: Date) => d.getFullYear() * 12 + d.getMonth();
const fromMonthKey = (k: number) => day(Math.floor(k / 12), k - Math.floor(k / 12) * 12, 1);
const sameMonth = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

/* ---------------------------------------------------------------- today
   The browser's own day, in its own time zone, moving on at midnight while a calendar is shown. Unknown (null) on the
   server and while the browser hydrates what the server wrote: a server in another time zone, or one that rendered
   just before midnight, would mark another day than the reader's, so the marker (and a month taken from today) waits
   for the render right after hydration. A browser rendering on its own knows it from the first render. */
/* one watch for every calendar and picker on the page: a timer and a listener, however many subscribe */
const dayWatchers = new Set<() => void>();
let unwatchDay: (() => void) | null = null;
function watchDay(on: () => void) {
  dayWatchers.add(on);
  unwatchDay ??= startDayWatch(() => dayWatchers.forEach((f) => f()));
  return () => { dayWatchers.delete(on); if (!dayWatchers.size && unwatchDay) { unwatchDay(); unwatchDay = null; } };
}
function startDayWatch(on: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  /* look at the day, and wait for the next local midnight from now: the time zone may have changed since (a laptop
     that travelled), so the wait is measured again each time, never kept from before */
  const arm = () => {
    clearTimeout(timer);
    const n = new Date(), next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
    timer = setTimeout(check, next.getTime() - n.getTime() + 1000);
  };
  const check = () => { zone = readZone(); arm(); on(); };
  zone = readZone();
  arm();
  /* a sleeping computer holds its timers, and its zone may have changed: look again when the page is shown */
  document.addEventListener('visibilitychange', check);
  return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', check); };
}
/* The day is kept as its civil key (yyyymmdd), never as a Date: a Date is an instant, and noon of today in one zone
   is another day in a zone 13 hours away (from Honolulu to Auckland, noon on the 30th is the 1st). The zone is part
   of the snapshot, so a change of zone renders again and the formatters are built for the new one. It is read when
   a calendar starts watching and whenever the day is looked at again (a timer, the page shown), not in each render. */
let zone = '';
const readZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone ?? String(new Date().getTimezoneOffset());
const todayNow = () => `${ymd(new Date())} ${zone ||= readZone()}`;
type Today = { key: number; zone: string };
function useToday(): Today | null {
  const s = useSyncExternalStore(watchDay, todayNow, () => null);
  return useMemo(() => (s === null ? null : { key: +s.slice(0, 8), zone: s.slice(9) }), [s]);
}
/* the year is floored and the rest taken from it, so a year before 1 (ymd -8885 is 15 November, year -1) decodes too */
const fromKey = (k: number) => { const y = Math.floor(k / 10000), r = k - y * 10000; return day(y, Math.floor(r / 100) - 1, r % 100); };
const keyOf = (d: Date | null) => (d ? ymd(d) : null);
const dayOf = (k: number | null) => (k === null ? null : fromKey(k));
/* A day a component keeps itself (a value it was not given, a range's first day, the day under the pointer) is held
   as its civil key, like the month on show: kept as a Date, it would read as another day after a change of time
   zone. A value the app passes is the app's: it is read in the zone in force (pass local dates, see the README). */
function useDayValue(value: Date | null | undefined, defaultValue: Date | null, onChange?: (d: Date | null) => void): [Date | null, (d: Date | null) => void, () => void] {
  const [k, setK, reset] = useResettable<number | null>(value === undefined ? undefined : keyOf(value), keyOf(defaultValue));
  /* the committed onChange, as useResettable keeps its own (#488) */
  const cb = useRef(onChange);
  useInsertionEffect(() => { cb.current = onChange; });
  return [value === undefined ? dayOf(k) : value, useCallback((d: Date | null) => { setK(keyOf(d)); cb.current?.(d); }, [setK]), reset];
}
/* an element the page shows: checkVisibility (with visibility: hidden counted) where there is one; else a box laid
   out (in a document with no layout at all, as in a test without a browser, everything counts as shown) */
const shownOnPage = (el: HTMLElement) => {
  const c = (el as HTMLElement & { checkVisibility?: (o?: object) => boolean }).checkVisibility;
  if (c) return c.call(el, { visibilityProperty: true });
  if (document.documentElement.getClientRects().length === 0) return true;
  return el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
};
/* two months side by side need this much room: 2 × 7 days of 40 px, 24 px between (the stylesheet's container query) */
const PAIR_WIDTH = 584;
/* stands in for the month while it is not known yet; never shown (the grid is drawn empty) */
const NO_MONTH = day(2000, 0, 1);

/* ================================================================================================ Calendar */
/* a RangeCalendar around a Calendar: the days show the range and a pick goes to it */
/* months: how many months the range asks for side by side (#5); room: how many the picker holding it has room for (from
   the window), or null on the page, where the calendar's container decides */
type RangeCtx = { start: Date | null; end: Date | null; pick: (d: Date) => void; reach: (d: Date) => boolean; starts: string; ends: string; months: 1 | 2; room: 1 | 2 | null;
  /* a range just completed (its days' keys), until the parent takes it, and whether the commit that ends the
     choosing is still to come: in both the month on show and the focused day stay, taken (at once or later) or refused */
  asked: { current: { start: number; end: number; fresh: boolean } | null } };
const RangeContext = /* @__PURE__ */ createContext<RangeCtx | null>(null);

type CalendarOptions = {
  value?: Date | null; defaultValue?: Date | null; onChange?: (date: Date) => void;
  /** the earliest day that can be chosen; earlier days are disabled, and the keyboard, the month buttons and the year
      grid stop there */
  min?: Date;
  /** the latest day that can be chosen; later days are disabled, and the keyboard, the month buttons and the year
      grid stop there */
  max?: Date;
  /** return true for days that cannot be chosen (weekends, holidays…) */
  isDateDisabled?: (date: Date) => boolean;
  /** BCP 47 locale for month and weekday names and the words it writes (default: the ThemeProvider's `locale`, else
      'en-US'). Months and days are Gregorian: where the locale's calendar has others (Persian, Islamic), dates are
      written on the Gregorian calendar, in the locale's language */
  locale?: string;
  /** 0 = Sunday (default), 1 = Monday */
  weekStartsOn?: 0 | 1;
  /** move focus to the selected (or today's) day when shown; not if the focus moves elsewhere first (inside a shadow
      root, a move between two of its elements is not seen) */
  autoFocus?: boolean;
  /** the month shown while there is no value (default: this month), e.g. when the likely dates are far from today */
  defaultMonth?: Date;
  /** open on the days (default), the months or the years — a birth date is quicker to reach by its year */
  openTo?: 'day' | 'month' | 'year';
  /** how the month and year are picked: grids (default) or wheels */
  monthPicker?: 'grid' | 'wheel';
};
export type CalendarProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onChange' | 'defaultValue' | 'defaultChecked'> & CalendarOptions & {
  /** names the month grid (default: the month and year it shows); with two months, the pair */
  'aria-label'?: string;
};

/* a day's full date, worked out once: 42 of them are the dear part of a month's render */
const fulls = new WeakMap<object, Map<number, string>>();
const fullOf = (f: { format: (d: Date) => string }, d: Date) => { let m = fulls.get(f); if (!m) fulls.set(f, (m = new Map())); const k = d.getTime(); let t = m.get(k); if (t === undefined) { if (m.size > 366) m.clear(); m.set(k, (t = f.format(d))); } return t; };
/* the months a swipe moves, drawn apart from the calendar (calendar-swipe.ts), and again only when something in `of`, all
   that `draw` reads, has changed: not for a focus moved, nor for the month the header names */
const MonthStrip = /* @__PURE__ */ memo(function MonthStrip({ swipe, draw, still }: { of: readonly unknown[]; still: () => boolean; swipe: Pick<ReturnType<typeof useMonthSwipe>, 'track' | 'strip' | 'placed'>; draw: (mid: number) => ReactNode }) {
  const [on, setOn] = useState(false), [mid, setMid] = useState(0);
  useIsoLayoutEffect(() => { swipe.strip.current = (m) => { setOn(true); if (m !== undefined) setMid(m); }; return () => { swipe.strip.current = () => {}; }; }, [swipe.strip]);
  /* on a touch screen, once the calendar (and the sheet it came in) is at rest */
  useEffect(() => {
    if (typeof matchMedia !== 'function' || !matchMedia('(any-pointer: coarse)').matches || still()) return;
    const t = setTimeout(() => setOn(true), 600);
    return () => clearTimeout(t);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useIsoLayoutEffect(() => { if (on) swipe.placed(); }, [on]);   // eslint-disable-line react-hooks/exhaustive-deps
  return on ? <div className="sg-calendar__strip" aria-hidden="true" inert={INERT}><div ref={swipe.track} className="sg-calendar__track">{draw(mid)}</div></div> : null;
}, (a, b) => a.of.every((x, i) => Object.is(x, b.of[i])));

export const Calendar = /* @__PURE__ */ forwardRef<HTMLDivElement, CalendarProps>(function Calendar(
  { value, defaultValue = null, onChange, min, max, isDateDisabled, locale: localeProp, weekStartsOn = 0, autoFocus, defaultMonth, openTo = 'day', monthPicker = 'grid', className, 'aria-label': ariaLabel, onFocus, onBlur, ...rest }, ref,
) {
  const [v, setV] = useDayValue(value, defaultValue, onChange as (d: Date | null) => void);
  const range = useContext(RangeContext);
  /* while the end is being chosen, the day under the pointer (or keyboard focus) previews it */
  const [hoverK, setHoverK] = useState<number | null>(null);
  const hover = dayOf(hoverK), setHover = (d: Date | null) => setHoverK(keyOf(d));
  /* today's civil day (yyyymmdd) and its year and month: compared as numbers, never through a Date kept from an
     earlier render (see useToday) */
  const now = useToday(), todayK = now ? now.key : null;
  const todayY = todayK === null ? null : Math.floor(todayK / 10000), todayM = todayK === null ? -1 : Math.floor(todayK / 100) % 100 - 1;
  /* two months asked for with min and max in one month: that month, known without today (on the server too) */
  const boundMonth = range?.months === 2 && min && max && sameMonth(min, max) ? day(min.getFullYear(), min.getMonth(), 1) : null;
  const initial = v ?? (defaultMonth ? day(defaultMonth.getFullYear(), defaultMonth.getMonth(), 1) : todayK === null ? null : fromKey(todayK));
  /* The focused day and the month on show are kept as civil numbers (yyyymmdd; year × 12 + month), like today, and
     made into Dates (local noon) in each render: a Date kept from before is an instant, and after a change of time
     zone it can read as the day before (the 1st, local noon in Auckland, is the 31st in Honolulu). */
  const [focusedK, setFocusedK] = useState<number>(() => ymd(initial ?? NO_MONTH));
  const focused = fromKey(focusedK);
  /* the month came from the bounds before today was known: the focused day is provisional until today comes (or a
     day is focused or chosen first) */
  const boundFocus = useRef(initial === null && boundMonth !== null);
  const setFocused = (u: Date | ((f: Date) => Date)) => { boundFocus.current = false; setFocusedK((k) => ymd(typeof u === 'function' ? u(fromKey(k)) : u)); };
  /* null: no value, no defaultMonth and today not known yet (hydrating); the month comes with today, below */
  /* the bounds' month shows before today is known; the focused day still waits for today (it wins within the bounds) */
  const [shownM, setShownM] = useState<number | null>(() => { const m = initial ?? boundMonth; return m && monthKey(m); });
  const setMonth = (d: Date) => setShownM(monthKey(d));
  /* two months side by side (#5): asked for by the range; shown when the bounds leave more than one month and, unless
     the picker holding it decided from the viewport, when its container has room (until it is measured, as asked:
     the stylesheet hides the second month in a narrower container, on the server too) */
  const minM = min ? monthKey(min) : -Infinity, maxM = max ? monthKey(max) : Infinity;
  /* the container's room for two: null until measured (the server, the first render), while the stylesheet decides */
  const [fits, setFits] = useState<boolean | null>(null);
  /* unmeasured: two asked for, more than one month within the bounds, and the container not measured yet */
  const asked = range?.months === 2, sized = asked && range.room === null, unmeasured = sized && fits === null && maxM > minM;
  const count: 1 | 2 = asked && maxM > minM && (range.room !== null ? range.room === 2 : fits !== false) ? 2 : 1;
  /* the first month shown, when two are asked for (also while one is shown): from min's month to the month before
     max's with two, to max's with one, so no month shown is past them (only the view is held there; the value is not
     changed). The month and year pickers keep the month chosen in them (shownM): the last month shows second */
  const firstM = shownM === null ? null : asked ? Math.max(minM, Math.min(maxM - (count - 1), shownM)) : shownM;
  const pending = firstM === null, month = firstM === null ? NO_MONTH : fromMonthKey(firstM);
  const chosen = shownM === null || !asked ? month : fromMonthKey(Math.max(minM, Math.min(maxM, shownM)));
  const shownMonths = count === 2 ? [month, fromMonthKey(monthKey(month) + 1)] : [month];
  /* a day in one of the months shown */
  const inView = (d: Date, first = monthKey(month)) => { const k = monthKey(d); return k >= first && k < first + count; };
  /* the day that takes the Tab key: the focused one, or, when bounds (or a narrower container) moved the view away
     from it, its date in the first month shown; within min and max, so the grid always has one that can be chosen.
     Until the container is measured, in the first month (the stylesheet may hide the second) */
  const tabDay = (() => {
    if (!asked || pending) return focused;
    let d = focused;
    if (!(unmeasured ? sameMonth(focused, month) : inView(focused))) {
      const last = day(month.getFullYear(), month.getMonth() + 1, 0).getDate();
      d = day(month.getFullYear(), month.getMonth(), Math.min(focused.getDate(), last));
    }
    if (min && ymd(d) < ymd(min)) d = day(min.getFullYear(), min.getMonth(), min.getDate());
    if (max && ymd(d) > ymd(max)) d = day(max.getFullYear(), max.getMonth(), max.getDate());
    return d;
  })();
  useIsoLayoutEffect(() => {
    if (todayK === null) return;
    const d = fromKey(todayK);
    if (pending) { setMonth(d); setFocused(d); }
    else if (boundFocus.current) setFocusedK(todayK);   /* the month came from the bounds: the focused day is today's */
  }, [todayK]);
  /* provisional no longer once the render with today's day is in (not when it is asked for: an effect of the render
     before would take the old day) */
  useIsoLayoutEffect(() => { if (boundFocus.current && todayK !== null && focusedK === todayK) boundFocus.current = false; }, [focusedK, todayK]);
  const wheels = monthPicker === 'wheel';
  const [view, setView] = useState<'day' | 'month' | 'year'>(wheels && openTo === 'year' ? 'month' : openTo);
  const root = useRef<HTMLDivElement>(null), bodies = useRef<(HTMLTableSectionElement | null)[]>([]);
  const rootRef = useMemo(() => mergeRefs(ref, root), [ref]);
  const locale = useLocaleOf(localeProp), t = useMessages(locale).date;
  /* a built-in word in a language other than the calendar's (English under 'ja-JP') is marked with its language */
  const fb = (key: keyof typeof t) => fallbackLang(locale, isSupplied(t, key));
  const id = useStableId('sg-cal');
  const fmt = useMemo(() => ({
    title: dateFormat(locale, { year: 'numeric', month: 'long' }),
    full: dateFormat(locale, { dateStyle: 'full' }),
    wdShort: dateFormat(locale, { weekday: 'narrow' }),
    wdLong: dateFormat(locale, { weekday: 'long' }),
    month: dateFormat(locale, { month: 'long' }),
    year: dateFormat(locale, { year: 'numeric' }),
    /* a formatter keeps the time zone it was built in: built again when the zone changes */
  }), [locale, now?.zone]);
  /* the years min..max (or a century back and twenty years on from today); months outside min / max are passed over */
  const thisYear = todayY ?? chosen.getFullYear();
  const y0 = min ? min.getFullYear() : thisYear - 100, y1 = max ? max.getFullYear() : thisYear + 20;
  const years = useMemo(() => Array.from({ length: y1 - y0 + 1 }, (_, i) => ({ value: y0 + i, label: fmt.year.format(day(y0 + i, 0, 1)) })), [y0, y1, fmt]);
  const months = useMemo(() => Array.from({ length: 12 }, (_, m) => ({
    value: m, label: fmt.month.format(day(2000, m, 1)),
    disabled: Boolean((min && (chosen.getFullYear() * 12 + m) < min.getFullYear() * 12 + min.getMonth()) || (max && (chosen.getFullYear() * 12 + m) > max.getFullYear() * 12 + max.getMonth())),
  })), [fmt, chosen.getFullYear(), min ? ymd(min) : 0, max ? ymd(max) : 0]);
  /* year first where the locale writes it first ("2026년 11월"), month first otherwise ("November 2026") */
  const yearFirst = useMemo(() => { const p = fmt.title.formatToParts(day(2000, 0, 1)); return p.findIndex((x) => x.type === 'year') < p.findIndex((x) => x.type === 'month'); }, [fmt]);
  const toMonth = (y: number, m: number) => {
    let t = day(y, m, 1);
    if (min && t.getFullYear() * 12 + t.getMonth() < min.getFullYear() * 12 + min.getMonth()) t = day(min.getFullYear(), min.getMonth(), 1);
    if (max && t.getFullYear() * 12 + t.getMonth() > max.getFullYear() * 12 + max.getMonth()) t = day(max.getFullYear(), max.getMonth(), 1);
    setMonth(t);
    setFocused((f) => { const last = day(t.getFullYear(), t.getMonth() + 1, 0).getDate(); return day(t.getFullYear(), t.getMonth(), Math.min(f.getDate(), last)); });
  };
  /* from a wheel: the month may move to stay within the bounds (a year at its end) */
  const [turns, setTurns] = useState(0);
  const beside = useMemo(() => ({ turns, from: v ? ymd(v) : 0 }), [turns, v ? ymd(v) : 0]);
  const turnTo = (y: number, m: number) => { setTurns((n) => n + 1); toMonth(y, m); };
  /* swap days ↔ months / years: a grid blooms from the chip that opened it (the pop spring, from 0.6 × 0.3 like a
     menu); the days rise back in. Reduced motion: a fade */
  const viewBox = useRef<HTMLDivElement>(null), firstView = useRef(true), opener = useRef<HTMLElement | null>(null);
  useIsoLayoutEffect(() => {
    if (firstView.current) { firstView.current = false; return; }
    const b = viewBox.current; if (!b) return;
    if (prefersReducedMotion(b)) { fade(b, 0, 1, timing.appear); return; }
    const o = opener.current;
    if (view !== 'day' && o) {
      const r = b.getBoundingClientRect(), c = o.getBoundingClientRect();
      b.style.transformOrigin = `${(c.left + c.width / 2 - r.left).toFixed(1)}px 0px`;
      animate(b, [{ transform: 'scale(0.6, 0.3)', opacity: 0 }, { transform: 'none', opacity: 1 }], 'pop');
    } else animate(b, [{ transform: 'translateY(6px) scale(0.98)', opacity: 0 }, { transform: 'none', opacity: 1 }], 'smooth');
  }, [view]);
  /* back to the days, focus on the day grid's tab stop as committed when the frame runs: a closure's own `focused` is
     the render it was made in, before a month picked with it has clamped the day (#89) */
  const backToDays = () => { opener.current = null; setView('day'); keyboard.current = true; requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>('.sg-day[tabindex="0"]')?.focus({ preventScroll: true })); };
  const focusSoon = (sel: string) => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true }));
  const yearPage = useRef<(dir: number) => void>(() => {});
  const [yearEdge, setYearEdge] = useState({ top: false, bottom: false });

  const disabled = (d: Date) => (min && ymd(d) < ymd(min)) || (max && ymd(d) > ymd(max)) || Boolean(isDateDisabled?.(d));
  /* follow an outside change of value to its month (with two shown, only when it is in neither: a start picked in the
     second month leaves the pair where it is) */
  useEffect(() => {
    const a = range?.asked.current;
    if (a) {
      const taken = v && range!.end && ymd(v) === a.start && ymd(range!.end) === a.end;
      if (taken || !a.fresh) range!.asked.current = null;
      if (taken || a.fresh) return;
    }
    if (v && (pending || !inView(v))) { setMonth(v); setFocused(v); }
  }, [v ? ymd(v) : 0]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* the month changed: slide the grids (and their months' names) in from the side it came from, mirrored right to
     left */
  const last = useRef(firstM), turning = useRef(false), swiped = useRef(false), swipeFocus = useRef(false);
  useIsoLayoutEffect(() => {
    const prev = last.current; last.current = firstM;
    if (prev !== firstM) swiped.current = turning.current;
    if (turning.current) { turning.current = false; return; }   /* turned by a swipe: the months are already moving */
    const els = root.current ? [...root.current.querySelectorAll<HTMLElement>('.sg-calendar__body, .sg-calendar__mtitle')] : [];
    if (!els.length || prev === null || firstM === null || prev === firstM) return;   /* the first month known does not slide in */
    const dir = (firstM > prev ? 1 : -1) * (getComputedStyle(els[0]).direction === 'rtl' ? -1 : 1);
    for (const b of els) {
      if (prefersReducedMotion(b)) fade(b, 0, 1, timing.appear);
      else animate(b, [{ transform: `translateX(${dir * 28}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 'smooth');
    }
  }, [firstM]);

  /* one month shown instead of two, or two instead of one, with the focus in the calendar: the focused element may have
     gone (a day hidden by the stylesheet, or moved to the other grid), so focus fell to the page (an arrow at a limit
     keeps it: it is unavailable, not disabled). It goes back to the day, its month brought in if it is no longer
     shown, or from a control to the days' tab stop; in the next frame, and only if nothing has taken the focus since */
  const inside = useRef<'day' | 'other' | null>(null), lastCount = useRef(count);
  /* the focus is lost: on the page itself, on an element no longer in it, or on one of the calendar's controls just
     disabled (while the month is not yet known; it still holds the focus until the browser moves it) */
  const lost = () => {
    const at = deepActive() as (HTMLElement & { disabled?: boolean }) | null;   /* the control itself, inside a shadow root too */
    return !at || at === document.body || !at.isConnected || (!!at.disabled && !!root.current?.contains(at));
  };
  useIsoLayoutEffect(() => {
    const was = lastCount.current; lastCount.current = count;
    const what = inside.current;
    if (was === count || pending || !what || !lost()) return;
    inside.current = null;   /* given back once; a later loss is not this one */
    if (what === 'day' && !inView(focused)) setMonth(focused);
    const sel = what === 'day' ? `.sg-day[data-date="${toISODate(focused)}"]` : '.sg-day[tabindex="0"]';
    /* a press or a focus outside the calendar before the frame is a choice of where the focus goes: nothing is given
       back. Cut short by another change of count first, it is handed on to that one */
    let frame = 0, settled = false;
    /* heard on the document and on the shadow roots the calendar is in: a focus moved within one does not leave it */
    const at: EventTarget[] = [document, ...shadowRootsOf(root.current)];
    const off = () => at.forEach((t) => { t.removeEventListener('pointerdown', outside, true); t.removeEventListener('focusin', outside, true); });
    const outside = (e: Event) => { if (!eventWithin(e, root.current)) { settled = true; cancelAnimationFrame(frame); off(); } };
    at.forEach((t) => { t.addEventListener('pointerdown', outside, true); t.addEventListener('focusin', outside, true); });
    frame = requestAnimationFrame(() => { settled = true; off(); if (lost()) root.current?.querySelector<HTMLElement>(sel)?.focus({ preventScroll: true }); });
    return () => { cancelAnimationFrame(frame); off(); if (!settled) inside.current = what; };
  }, [count]);
  /* the container's room, while two months are asked for and the calendar sizes itself (2 × 7 days of 40 px and the
     24 px between them, as the stylesheet's container query) */
  useIsoLayoutEffect(() => {
    const box = root.current?.parentElement;
    if (!sized || !box) return;
    if (typeof ResizeObserver === 'undefined') { setFits(true); return; }   /* nothing to measure with: as asked */
    const ro = new ResizeObserver(([e]) => setFits(e.contentRect.width >= PAIR_WIDTH));   /* as the stylesheet: (width < 584px) is one */
    ro.observe(box);
    return () => ro.disconnect();
  }, [sized]);

  /* keep keyboard focus on the focused day after it moves (only when focus is already in the grid) */
  const keyboard = useRef(false);
  useEffect(() => {
    if (!keyboard.current) return;
    keyboard.current = false;
    const still = swipeFocus.current; swipeFocus.current = false;   /* after a swipe the focus scrolls nothing: the days are where the hand left them */
    root.current?.querySelector<HTMLButtonElement>(`[data-date="${toISODate(focused)}"]`)?.focus({ preventScroll: still });
  }, [focusedK, firstM]);   /* (two months: the same day may have moved to the other grid) */
  /* a flag no move took (going back to the same month's days) is dropped once the render is in, so a later move made
     elsewhere (the next month's button) does not pull focus into the grid */
  useEffect(() => { keyboard.current = false; swipeFocus.current = false; });
  /* once the month is known and, asked for two on the page, the container measured (the tab stop may move then), and
     once its day is shown (a calendar mounted hidden waits to be shown); not if the app has put the focus elsewhere
     meanwhile */
  /* It gives up if the focus is moved elsewhere while it waits (a focus or a press outside the calendar), not because
     something else has it: the button that opened the calendar may still have it. It waits for today when the month
     came from the bounds (the day it would take is provisional). Done only once the day has the focus (read in the
     calendar's own root, a shadow root too); a calendar shown later (mounted hidden) is tried again when it gets a
     size, or on its next render. Its listeners go once it is done or has given up */
  const autoDone = useRef(false), autoGaveUp = useRef(false), autoTry = useRef<() => void>(() => {}), autoOff = useRef<() => void>(() => {});
  const tryAuto = () => {
    if (!autoFocus || pending || unmeasured || boundFocus.current || autoDone.current || autoGaveUp.current) return;
    const btn = root.current?.querySelector<HTMLButtonElement>(`.sg-day[data-date="${toISODate(tabDay)}"]`);
    if (!btn || !shownOnPage(btn)) return;
    btn.focus({ preventScroll: true });
    const host = btn.getRootNode() as Document | ShadowRoot;
    if (host.activeElement === btn) { autoDone.current = true; autoOff.current(); }
  };
  /* the attempt as committed (#521): a render thrown away does not change the day it would focus */
  useInsertionEffect(() => { autoTry.current = tryAuto; });
  useEffect(() => { autoTry.current(); });
  useEffect(() => {
    const el = root.current;
    if (!autoFocus || !el || autoDone.current || autoGaveUp.current) return;
    const away = (e: Event) => { if (!autoDone.current && !eventWithin(e, el)) { autoGaveUp.current = true; autoOff.current(); } };
    const at: EventTarget[] = [document, ...shadowRootsOf(el)];   /* a focus moved within a shadow root does not leave it */
    at.forEach((t) => { t.addEventListener('focusin', away, true); t.addEventListener('pointerdown', away, true); });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => autoTry.current());
    ro?.observe(el);
    const off = autoOff.current = () => { at.forEach((t) => { t.removeEventListener('focusin', away, true); t.removeEventListener('pointerdown', away, true); }); ro?.disconnect(); };
    return off;
  }, [autoFocus]);

  const goMonth = (n: number) => {
    const m = addMonths(month, n);
    setMonth(m);
    /* (a neighbouring month's day, shown in the grid's corner, can have the focus: a month on may be out of the view) */
    const to = (f: Date) => { const t = addMonths(f, n); return inView(t, monthKey(m)) ? t : addMonths(f, (m.getFullYear() - f.getFullYear()) * 12 + m.getMonth() - f.getMonth()); };
    setFocused((f) => (inView(f, monthKey(m)) ? f : to(f)));
  };
  /* 6 weeks starting on weekStartsOn, so the grid never changes height */
  const weeksOf = (first: Date) => { const s0 = addDays(first, -((first.getDay() - weekStartsOn + 7) % 7)); return Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(s0, w * 7 + i))); };
  const weeks = weeksOf(month), start = weeks[0][0];
  const pair = count === 2;
  const canGo = (n: number) => (n < 0 ? !(min && ymd(addDays(addMonths(month, n + 1), -1)) < ymd(min)) : !(max && ymd(addMonths(month, n + count - 1)) > ymd(max)));
  const given = [count, min && ymd(min), max && ymd(max), v && ymd(v), range?.start && ymd(range.start), range?.end && ymd(range.end), weekStartsOn, todayK, now?.zone].join();
  const swipe = useMonthSwipe(viewBox, view === 'day' && !pending, firstM, given, canGo, (n) => { turning.current = swipe.turning(); if (holdsFocus(viewBox.current)) { keyboard.current = true; swipeFocus.current = true; } goMonth(n); });
  /* the month the header names: the one a swipe is on its way to */
  const named = swipe.to ? addMonths(month, swipe.to) : month, named2 = addMonths(named, 1);
  /* a month as the calendar draws it, for the strip (words and no buttons); `at` is their place, in grids from the first */
  const peek = (at: number) => { const m = addMonths(month, at); const blank = (d: Date) => pair && !sameMonth(d, m);
    /* the range's run that starts in this cell: from the range's start, the week's or (two months) the month's first day */
    const to = range?.end ?? candidate, s0 = range?.start ? ymd(range.start) : 0, e0 = s0 && to ? ymd(to) : 0;
    const inRun = (d: Date) => e0 > s0 && !blank(d) && ymd(d) >= s0 && ymd(d) <= e0;
    const run = (wk: Date[], i: number) => { if (!inRun(wk[i]) || (i && inRun(wk[i - 1]))) return 0; let n = 1; while (i + n < 7 && inRun(wk[i + n])) n++; return n; };
    return (
    <div key={`peek${ymd(m)}`} className="sg-calendar__peek" data-pair={pair || undefined} data-at={at} style={{ '--_at': at } as CSSProperties}>
      <table className="sg-calendar__grid" aria-multiselectable={range ? true : undefined}><thead><tr>{weeks[0].map((d) => <th key={d.getDay()}>&nbsp;</th>)}</tr></thead>
        <tbody>{weeksOf(m).map((wk, i) => <tr key={i}>{wk.map((d, j) => {
          const k = ymd(d), sel = range ? Boolean((range.start && k === ymd(range.start)) || (range.end && k === ymd(range.end))) : !!v && k === ymd(v);
          const n = run(wk, j);
          return <td key={k}>{n > 0 && <span className="sg-calendar__run" data-kind={range?.end ? undefined : 'faint'} style={{ '--_n': n } as CSSProperties} />}{!blank(d) && <span className="sg-day" aria-pressed={sel} aria-disabled={disabled(d) || undefined} data-today={k === todayK ? '' : undefined} data-outside={sameMonth(d, m) ? undefined : ''}>{range && sel && <span className="sg-day__face" />}<span>{d.getDate()}</span></span>}</td>;
        })}</tr>)}</tbody></table>
    </div>); };
  const focusDay = (d0: Date) => {
    /* keyboard movement stays inside min / max; days disabled by isDateDisabled stay focusable (aria-disabled) */
    let d = d0;
    if (min && ymd(d) < ymd(min)) d = day(min.getFullYear(), min.getMonth(), min.getDate());
    if (max && ymd(d) > ymd(max)) d = day(max.getFullYear(), max.getMonth(), max.getDate());
    /* a press that stays put (at min or max) changes no state, so nothing would take the flag: leave it down */
    if (ymd(d) === focusedK) return;
    keyboard.current = true;
    setFocused(d);
    /* past the months shown, they move only as far as it takes to show the day: past the second, it becomes the
       second */
    if (!inView(d)) setShownM(monthKey(d) > monthKey(month) ? monthKey(d) - (count - 1) : monthKey(d));
  };
  const onKey = (e: KeyboardEvent<HTMLTableElement>) => {
    const k = e.key;
    const dow = (focused.getDay() - weekStartsOn + 7) % 7;
    /* the arrows go the way the days are laid out: right to left, the left arrow is the next day */
    const ahead = getComputedStyle(e.currentTarget).direction === 'rtl' ? -1 : 1;
    let d: Date | null = null;
    if (k === 'ArrowLeft') d = addDays(focused, -ahead);
    else if (k === 'ArrowRight') d = addDays(focused, ahead);
    else if (k === 'ArrowUp') d = addDays(focused, -7);
    else if (k === 'ArrowDown') d = addDays(focused, 7);
    else if (k === 'Home') d = addDays(focused, -dow);
    else if (k === 'End') d = addDays(focused, 6 - dow);
    else if (k === 'PageUp') d = addMonths(focused, e.shiftKey ? -12 : -1);
    else if (k === 'PageDown') d = addMonths(focused, e.shiftKey ? 12 : 1);
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); if (!disabled(focused)) { if (range) range.pick(focused); else setV(focused); } return; }
    if (!d) return;
    e.preventDefault();
    focusDay(d);
  };

  const titleId = `${id}-title`;

  /* ---- the range band: the days between lie in a groove (the path a range is laid along: depth -1) holding the
     accent's soft tint, one strip in reading order drawn as runs per week behind the days, rounded at the week's
     edges and concentric with the end beads. While the end is chosen the tint's head follows the pointer (or
     keyboard focus) on the snappy spring, flowing round the week's end; a picked end, or a new start, opens its
     accent face (not the day, not its number) from the centre on the pop spring. Reduced motion: the final
     geometry, no springs. */
  const bands = useRef<HTMLDivElement>(null);
  /* draw: this render's painting (its runs, kind and geometry), set again by every render, so a loop started by an
     earlier one paints what is shown now: an end picked mid-spring is a committed range, not the preview (#94) */
  /* geo: the grids the head's pixels were measured in (bandGeometry's sig for each, the first grid's first day, how
     many months); when it changes (a resize across the calendar's cap, a row or header growing, weekStartsOn) the
     head snaps to the new geometry instead of springing on from a place, and with a velocity, that no longer means
     anything (#108). month: the days as laid out (month, count, first weekday) */
  type BandEng = { H: Spring; stop: (() => void) | null; month: string; key: string; geo: string; sig: string; draw: (head: number) => void };
  const bandEng = useRef<BandEng | null>(null);
  const [resized, setResized] = useState(0);
  /* the day under the pointer, when it can end the range: asked once, for the band and the cells alike */
  const reached = range && range.start && !range.end && hover && range.reach(hover) ? hover : null;
  const candidate = reached && ymd(reached) !== ymd(range!.start!) ? reached : null;
  const hoverKey = candidate ? ymd(candidate) : 0;
  useIsoLayoutEffect(() => {
    const layer = bands.current, tbs = bodies.current.slice(0, count);
    /* no day grid (the months or years shown, or not known yet): a loop still running would paint segments no longer
       in the page, and draw would hold them; both stop, and the head moves on from where it was when days come back */
    if (!range || !layer || tbs.length < count || tbs.some((b) => !b?.parentElement) || view !== 'day' || pending) { const g = bandEng.current; if (g) { g.stop?.(); g.stop = null; g.draw = () => {}; } return; }
    const geos = tbs.map((tb) => bandGeometry(tb!, tb!.parentElement as HTMLElement));
    const cell = geos[0].cell || 40, pool = layer.children as HTMLCollectionOf<HTMLElement>, sig = geos.map((g) => g.sig).join(';');
    /* The band's position is a place along the days in order, `cell` px a day from the first grid's first cell: one
       strip across both months, so the head runs from the first month's last day to the second's first without
       crossing the gap. Each grid draws the part of it on its own days (with two, only its month's days: the others
       are blank). */
    const idx = (d: Date) => Math.round((d.getTime() - start.getTime()) / 864e5);
    const grids = tbs.map((tb, g) => {
      const table = tb!.parentElement as HTMLElement, m = shownMonths[g], rowY = geos[g].rowY;   /* rows: see bandGeometry */
      const o = idx(weeksOf(m)[0][0]), c = geos[g].cell || cell;   /* its own cells' width */
      return { table, rowY, o, c, lo: count === 2 ? idx(m) : o, hi: count === 2 ? idx(day(m.getFullYear(), m.getMonth() + 1, 0)) : o + 41, rtl: getComputedStyle(table).direction === 'rtl' };
    });
    /* the band's ends meet the circles of its first and last day, which sit in the middle of their cells */
    const size = geos[0].size, gap = cell ? (cell - size) / 2 : 0;
    const Lx = (i: number) => i * cell + gap, Rx = (i: number) => (i + 1) * cell - gap;
    type Run = [number, number, 'soft' | 'faint'];
    const paint = (runs: Run[]) => {
      let n = 0;
      for (const [a0, b0, kind] of runs) {
        const lo = Math.min(a0, b0), hi = Math.max(a0, b0);
        /* the strip is in the first grid's pixels (cell a day); each grid draws it in its own (G.c a day) */
        for (const G of grids) for (let r = 0; r < G.rowY.length && n < pool.length; r++) {
          const rs = G.o + r * 7, k = G.c / cell, WG = G.c * 7;
          /* only a row with a day of the band: where a circle is wider than its column, the band's end reaches past the
             column, at a week's end into the next row's place along the days */
          if (Math.min(hi, Math.min(rs + 7, G.hi + 1) * cell) - Math.max(lo, Math.max(rs, G.lo) * cell) < 1 + Math.max(0, -gap)) continue;
          const L = Math.max((lo - rs * cell) * k, gap, (G.lo - rs) * G.c + gap), R = Math.min((hi - rs * cell) * k, WG - gap, (G.hi + 1 - rs) * G.c - gap);
          if (R - L < 1) continue;
          const el = pool[n++];
          el.dataset.kind = kind; el.style.display = 'block';
          el.style.transform = `translate(${(G.table.offsetLeft + (G.rtl ? WG - R : L)).toFixed(2)}px, ${G.rowY[r].toFixed(2)}px)`;
          el.style.width = `${(R - L).toFixed(2)}px`;
          el.style.borderRadius = `${Math.min(size / 2, (R - L) / 2).toFixed(2)}px`;
        }
      }
      for (; n < pool.length; n++) pool[n].style.display = 'none';
    };
    const btnOf = (d: Date) => root.current?.querySelector<HTMLElement>(`.sg-day[data-date="${toISODate(d)}"]`) ?? null;
    const reduced = prefersReducedMotion(layer), sq = motionFor(layer).squash;
    /* the accent face opens from the centre on the pop spring: from 30 (calm) / 28 (lively) / 27 (playful) px to 36 */
    const seat = (d: Date) => { const f = btnOf(d)?.querySelector<HTMLElement>('.sg-day__face'); if (f && !reduced) animate(f, [{ transform: `scale(${((30 - 14 * sq) / 36).toFixed(3)})` }, { transform: 'none' }], 'pop'); };

    const startD = range.start;
    let st = bandEng.current;
    if (!startD) { st?.stop?.(); if (st) { st.stop = null; st.key = ''; } paint([]); return; }
    const sI = idx(startD), eI = range.end ? idx(range.end) : null, cI = candidate ? idx(candidate) : null;
    const tintTo = eI !== null ? Rx(eI) : cI !== null ? Rx(cI) : Lx(sI);
    const tintKind: Run[2] = eI !== null ? 'soft' : 'faint';
    const runsAt = (head: number): Run[] => (head > Lx(sI) + 1 ? [[Lx(sI), head, tintKind]] : []);
    const key = `${ymd(startD)}-${range.end ? ymd(range.end) : ''}`;
    if (!st) st = bandEng.current = { H: new Spring(tintTo, 'snappy', layer), stop: null, month: '', key: '', geo: '', sig: '', draw: () => {} };
    st.draw = (head) => paint(runsAt(head));
    const was = st.key, newStart = !was || was.split('-')[0] !== String(ymd(startD)), committed = eI !== null && was !== key && !newStart;
    /* the days laid out again (another month, one month or two, another first weekday) or measured again: the head's
       place along them is another, so it starts where it belongs */
    const laid = `${ymd(month)}|${count}|${weekStartsOn}`, geo = `${sig}|${ymd(start)}`;
    const fresh = st.month !== laid || !was || reduced || st.geo !== geo;
    const monthMoved = Boolean(st.month) && st.month.split('|')[0] !== String(ymd(month));
    st.key = key; st.month = laid; st.geo = geo; st.sig = sig;
    const e = st;
    const animateHead = (onTick?: () => void) => {
      if (e.stop) return;
      e.stop = loop((dt) => {
        /* reduced motion switched on mid-spring (by the theme, a scope or the system): the head is where it goes */
        if (prefersReducedMotion(layer)) e.H.jump(e.H.target); else e.H.step(dt);
        e.draw(e.H.value); onTick?.();
        if (!e.H.settled) return;
        e.H.jump(e.H.target); e.draw(e.H.value); e.stop = null;
        return false;
      });
    };
    if (fresh || newStart) {
      e.stop?.(); e.stop = null; e.H.jump(tintTo); paint(runsAt(tintTo));
      if (monthMoved && !swiped.current) play(layer, [{ opacity: 0 }, { opacity: 1 }], { duration: timing.bandIn, delay: timing.bandInDelay, fill: 'backwards' });   /* after the month's slide */
      if (newStart && was && !reduced) seat(startD);
      else if (committed && !monthMoved && !reduced) seat(range.end!);   /* an end chosen as the grid changed */
      return;
    }
    e.H.target = tintTo; animateHead();
    if (committed) seat(range.end!);
  }, [range?.start ? ymd(range.start) : 0, range?.end ? ymd(range.end) : 0, hoverKey, ymd(month), ymd(start), view, pending, count, asked, weekStartsOn, resized]);
  /* the cells' width follows the calendar's (up to its cap), and a row or the weekday header can grow: a resize of
     a table, its body or a row that changes what the band was drawn in paints it again (no range drawn: nothing to do) */
  const banded = Boolean(range) && view === 'day' && !pending;
  useEffect(() => {
    const tbs = bodies.current.slice(0, count).filter((b): b is HTMLTableSectionElement => Boolean(b?.parentElement));
    if (!banded || !tbs.length || typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(() => {
      const e = bandEng.current;
      if (e?.key && tbs.map((tb) => bandGeometry(tb, tb.parentElement as HTMLElement).sig).join(';') !== e.sig) setResized((n) => n + 1);
    });
    for (const tb of tbs) {
      ro.observe(tb); ro.observe(tb.parentElement!);
      for (const r of Array.from(tb.rows)) ro.observe(r);   /* one row growing as another shrinks leaves both boxes as they were */
    }
    return () => ro.disconnect();
  }, [banded, count, asked]);   /* asked for two, the grid is another element (inside the pair's wrapper) */
  /* unmounted, or hidden by Activity or Suspense: the loop stops and says so, so shown again a new spring can start. A
     layout effect: Suspense hiding a shown tree disconnects layout effects but keeps passive ones */
  useIsoLayoutEffect(() => () => { const e = bandEng.current; if (e) { e.stop?.(); e.stop = null; } }, []);

  /* two months: each grid is named by its month, and the caller's label names the pair. One header over both: the
     chips name the first month, the second month's name sits over its own grid, and the arrows stay at the end, so
     the header is as tall as one month's and the order of its controls is the same (#5, chosen from three studies) */
  const mtitle = (m: Date) => <div key={monthKey(m)} className="sg-calendar__mtitle" aria-hidden="true">{pending ? '' : fmt.title.format(m)}</div>;
  const chips = (
    <div className="sg-calendar__chips">
      {(() => {
        const chip = (which: 'year' | 'month') => {
          const open = !pending && (wheels ? view === 'month' : view === which);
          const shown = pending ? '' : which === 'year' ? fmt.year.format(named) : fmt.month.format(named);
          return (
            <button key={which} type="button" className="sg-calendar__chip" aria-expanded={open} disabled={pending || undefined}
              aria-label={`${shown ? `${shown}, ` : ''}${which === 'year' ? t.pickYear : t.pickMonth}`}
              onClick={(e) => {
                opener.current = e.currentTarget;
                if (open) { backToDays(); return; }
                setView(wheels ? 'month' : which);
                /* into the grid (or the wheels), so arrows and typing work at once */
                focusSoon(wheels ? '.sg-calendar__wheels [role="spinbutton"]' : '.sg-calendar__cell[aria-selected="true"], .sg-calendar__cell[tabindex="0"]');
              }}>
              <span>{shown}</span><ChevronDownIcon className="sg-calendar__chip-chevron" />
            </button>
          );
        };
        return yearFirst ? [chip('year'), chip('month')] : [chip('month'), chip('year')];
      })()}
    </div>
  );
  const back = useLimitPress(), on = useLimitPress();
  const [prev, next] = pending ? [
    <IconButton key="p" size="sm" icon={<ChevronLeftIcon />} label={t.prev} lang={fb('prev')} disabled />,
    <IconButton key="n" size="sm" icon={<ChevronRightIcon />} label={t.next} lang={fb('next')} disabled />,
  ] : view === 'year' ? [
    <IconButton key="p" size="sm" icon={<ChevronLeftIcon />} label={t.prevYears} lang={fb('prevYears')} {...back(yearEdge.top, () => yearPage.current(-1))} />,
    <IconButton key="n" size="sm" icon={<ChevronRightIcon />} label={t.nextYears} lang={fb('nextYears')} {...on(yearEdge.bottom, () => yearPage.current(1))} />,
  ] : view === 'month' ? [
    <IconButton key="p" size="sm" icon={<ChevronLeftIcon />} label={t.prevYear} lang={fb('prevYear')} {...back(chosen.getFullYear() <= y0, () => toMonth(chosen.getFullYear() - 1, chosen.getMonth()))} />,
    <IconButton key="n" size="sm" icon={<ChevronRightIcon />} label={t.nextYear} lang={fb('nextYear')} {...on(chosen.getFullYear() >= y1, () => toMonth(chosen.getFullYear() + 1, chosen.getMonth()))} />,
  ] : [
    <IconButton key="p" size="sm" icon={<ChevronLeftIcon />} label={t.prev} lang={fb('prev')} {...back(min ? ymd(addDays(month, -1)) < ymd(min) : false, () => goMonth(-1))} />,
    /* with two, the second month is the last one shown */
    <IconButton key="n" size="sm" icon={<ChevronRightIcon />} label={t.next} lang={fb('next')} {...on(max ? ymd(addMonths(month, count)) > ymd(max) : false, () => goMonth(1))} />,
  ];
  const navHidden = wheels && view === 'month' && !pending;
  const second = pair && view === 'day' ? mtitle(named2) : null;

  /* the range drawn: chosen, or from the start to the day under the pointer while the end is chosen */
  const lo = range?.start ?? null;
  const hi = range ? (range.end ?? reached) : null;
  const preview = Boolean(range && !range.end && hi);
  const a = lo && hi ? ymd(lo) : 0, z = lo && hi ? ymd(hi) : 0;
  const grid = (m: Date, gi: number) => {
    const wks = gi === 0 ? weeks : weeksOf(m);
    return (
      <table key={gi} role="grid" aria-labelledby={pair || ariaLabel ? undefined : titleId} aria-label={pair ? (pending ? undefined : fmt.title.format(m)) : ariaLabel}
        aria-multiselectable={range ? true : undefined} className="sg-calendar__grid" onKeyDown={onKey}
        onMouseLeave={range && !asked ? () => setHover(null) : undefined}>
        <thead>
          <tr>{wks[0].map((d) => <th key={d.getDay()} scope="col" abbr={fmt.wdLong.format(d)}>{fmt.wdShort.format(d)}</th>)}</tr>
        </thead>
        <tbody ref={(el) => { bodies.current[gi] = el; }} className="sg-calendar__body">
          {wks.map((wk, wi) => (
            <tr key={wi}>
              {wk.map((d, col) => {
                const k = ymd(d), out = !sameMonth(d, m);
                /* not known yet: drawn empty. With two months, a day of another month is a blank (it is in the other
                   grid, or past the pair) */
                if (pending || (pair && out)) return <td key={k} role="gridcell" />;
                const isToday = k === todayK, off = disabled(d);
                const sel = range ? Boolean((range.start && k === ymd(range.start)) || (range.end && k === ymd(range.end))) : v ? k === ymd(v) : false;
                const band = a && z && a !== z && k >= a && k <= z ? (k === a ? 'start' : k === z ? 'end' : 'mid') : undefined;
                /* what the day is to the range: its start, its end, or both (a range of one day) */
                const role = range && sel ? [range.start && k === ymd(range.start) ? range.starts : '', range.end && k === ymd(range.end) ? range.ends : ''].filter(Boolean).join(', ') : '';
                return (
                  <td key={k} role="gridcell" aria-selected={sel || (band === 'mid' && !preview)} data-band={band} data-col={band ? col : undefined} data-preview={band && preview ? '' : undefined}>
                    <button type="button" className="sg-day" data-date={toISODate(d)} tabIndex={k === ymd(tabDay) ? 0 : -1}
                      aria-pressed={sel} aria-current={isToday ? 'date' : undefined} aria-disabled={off || undefined}
                      data-today={isToday ? '' : undefined} data-outside={out ? '' : undefined}
                      onMouseEnter={range ? () => setHover(d) : undefined}
                      /* the keys move from the day that has the focus, however it got there (a screen reader's cursor, a
                         script), and it becomes the tab stop */
                      onFocus={() => { boundFocus.current = false; setFocusedK(k); if (range) setHover(d); }}
                      onClick={() => { if (off) return; setFocused(d); if (out) setMonth(d); if (range) range.pick(d); else setV(d); }}>
                      {range && sel && <span className="sg-day__face" aria-hidden="true" />}
                      {/* the number is what you see; the full date is what a screen reader hears */}
                      <span aria-hidden="true">{d.getDate()}</span>
                      <span className="sg-visually-hidden">{`${fullOf(fmt.full, d)}${isToday ? `, ${t.today}` : ''}${role ? `, ${role}` : ''}`}</span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    );
  };

  return (
    <div ref={rootRef} {...rest} className={cx('sg-calendar', className)} lang={localeProp ?? rest.lang} data-pair={pair || undefined}
      onFocus={(e) => { inside.current = (e.target as HTMLElement).classList.contains('sg-day') ? 'day' : 'other'; onFocus?.(e); }}
      /* leaving the calendar: focus moved elsewhere, or a press on the page. An element hidden by the stylesheet or
         disabled loses the focus without anyone moving it: that does not count, so the focus can be given back */
      onBlur={(e) => {
        const t = e.target as HTMLElement & { disabled?: boolean }, to = e.relatedTarget as Node | null;
        if (to ? !root.current?.contains(to) : t.offsetParent !== null && !t.disabled) inside.current = null;
        onBlur?.(e);
      }}>
      <div className="sg-calendar__head" data-split={pair || undefined}>
        {/* the title for assistive technology (and the grid's label); the chips are what you see. Two months: the pair
            ("November – December 2026"), each grid named by its own */}
        <h2 id={titleId} className="sg-visually-hidden" aria-live="polite">{pending || unmeasured ? '' : pair ? formatRange(fmt.title, month, shownMonths[1]) : fmt.title.format(month)}</h2>
        {/* asked for two, the header (and below, the grids) keep one structure whether one month or two is shown, so a
            resize across 584 px remounts nothing that may have the focus */}
        {asked ? (<>
          <div className="sg-calendar__half">{chips}</div>
          <div className="sg-calendar__half">{second}<div className="sg-calendar__nav" hidden={navHidden}>{prev}{next}</div></div>
        </>) : (<>
          {chips}
          <div className="sg-calendar__nav" hidden={navHidden}>{prev}{next}</div>
        </>)}
      </div>
      <div ref={viewBox} className="sg-calendar__view">
      {range && (view === 'day' || pending) && <div ref={bands} className="sg-calendar__bands" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <span key={i} className="sg-calendar__seg" />)}</div>}
      {/* while the month is not known yet, the days' grid is drawn empty (it keeps its size) */}
      {!pending && view === 'year' && !wheels ? (
        <YearGrid key={todayK === null ? 'guess' : 'today'} years={years} value={chosen.getFullYear()} current={todayY ?? -1} label={t.pickYear} pageRef={yearPage} onEdge={setYearEdge}
          onPick={(y) => { toMonth(y, chosen.getMonth()); opener.current = null; setView('month'); focusSoon('.sg-calendar__cell[aria-selected="true"]'); }} onCancel={backToDays} />
      ) : !pending && view === 'month' && !wheels ? (
        <MonthGrid months={months} value={chosen.getMonth()} current={chosen.getFullYear() === todayY ? todayM : -1} label={t.pickMonth} caption={fmt.year.format(chosen)}
          onPick={(m) => { toMonth(chosen.getFullYear(), m); backToDays(); }} onCancel={backToDays} />
      ) : !pending && view === 'month' ? (
        <div className="sg-calendar__wheels">
          <WheelBesideCtx.Provider value={beside}><WheelGroup rows={7} aria-label={t.pick}>
            {[
              <Wheel key="y" aria-label={t.year} options={years} value={chosen.getFullYear()} pageStep={10} onChange={(y) => turnTo(y, chosen.getMonth())} onCommit={backToDays} />,
              <Wheel key="m" aria-label={t.month} options={months} value={chosen.getMonth()} pageStep={3} onChange={(m) => turnTo(chosen.getFullYear(), m)} onCommit={backToDays} />,
            ][yearFirst ? 'slice' : 'reverse']()}
          </WheelGroup></WheelBesideCtx.Provider>
        </div>
      ) : asked ? (
        <div className="sg-calendar__pair" role={pair && ariaLabel ? 'group' : undefined} aria-label={pair ? ariaLabel : undefined} onMouseLeave={() => setHover(null)}>
          {shownMonths.map((m, gi) => <div key={gi} className="sg-calendar__month">{grid(m, gi)}</div>)}
        </div>
      ) : grid(month, 0)}
      {view === 'day' && !pending && <MonthStrip swipe={swipe} still={() => prefersReducedMotion(viewBox.current)}
        of={[firstM, given, isDateDisabled, hoverKey]} draw={(mid) => Array.from({ length: 2 * AHEAD + count }, (_, i) => mid - AHEAD + i).filter((n) => (n < 0 ? canGo(n) : n < count || canGo(n - count + 1))).map(peek)} />}
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------------------------------------ month / year grids
   A listbox laid out in three columns: arrows move a cell (up / down a row), Home / End the row's ends, Enter or a
   click chooses, Escape goes back to the days. The chosen cell fills from its middle on the pop spring (like a
   weekday); the current month or year has an accent ring. */
type Cell = { value: number; label: string; disabled?: boolean };
/* whether focus is inside `el`, asked of its own root: inside a shadow root, document.activeElement is the host */
const holdsFocus = (el: HTMLElement | null) => !!el && el.contains((el.getRootNode() as Document | ShadowRoot).activeElement);
function useGridKeys(cells: Cell[], at: number, onPick: (v: number) => void, onCancel: () => void, extra?: (e: KeyboardEvent<HTMLDivElement>, i: number) => number | null) {
  /* the focused cell is kept by its value, not its place: the year list moves by one when today passes New Year,
     and the keyboard must stay on the year that has focus, or on the nearest one still shown when that year has
     left the list (the oldest one) */
  const chosen = cells[at]?.value;
  const [focusValue, setFocusValue] = useState(chosen);
  /* the chosen cell moves the keyboard to it, unless the list holds focus: a chosen year that left the list (New Year)
     falls back to the nearest one, and the focus must not follow that fallback away from the year it is on */
  useEffect(() => { if (!holdsFocus(box.current)) setFocusValue(chosen); }, [chosen]);
  let focus = focusValue === undefined ? -1 : cells.findIndex((c) => c.value === focusValue);
  if (focus < 0 && focusValue !== undefined && cells.length) {
    focus = 0;
    cells.forEach((c, i) => { if (Math.abs(c.value - focusValue) < Math.abs(cells[focus].value - focusValue)) focus = i; });
  }
  if (focus < 0) focus = at;
  const box = useRef<HTMLDivElement>(null);
  /* the cells changed under the keyboard: whether the list held focus is read before React removes a cell (a removed
     cell takes focus with it, to the page), and afterwards focus is put on the focused cell and kept in sight */
  const shown = useRef(cells), held = useRef(false);
  if (shown.current !== cells) {
    held.current = typeof document !== 'undefined' && holdsFocus(box.current);
    shown.current = cells;
  }
  useIsoLayoutEffect(() => {
    if (!held.current) return;
    held.current = false;
    const el = box.current?.querySelector<HTMLElement>(`[data-i="${focus}"]`);
    if (!el) return;
    if (!isFocused(el)) el.focus({ preventScroll: true });
    el.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });   /* missing in jsdom (#818) */
  }, [cells]);
  const move = (i: number) => {
    const n = Math.max(0, Math.min(cells.length - 1, i));
    setFocusValue(cells[n]?.value);
    const el = box.current?.querySelector<HTMLElement>(`[data-i="${n}"]`);
    el?.focus({ preventScroll: true }); el?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion(el) ? 'instant' : 'smooth' });
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key, i = focus;
    let t: number | null = null;
    /* the cells mirror in a right-to-left page, and so do the left and right arrows (as in the day grid) */
    if (k === 'ArrowLeft' || k === 'ArrowRight') t = i + (k === 'ArrowRight' ? 1 : -1) * (getComputedStyle(e.currentTarget).direction === 'rtl' ? -1 : 1);
    else if (k === 'ArrowUp') t = i - 3; else if (k === 'ArrowDown') t = i + 3;
    else if (k === 'Home') t = i - (i % 3); else if (k === 'End') t = i - (i % 3) + 2;
    /* no cell to pick when the list is empty (a `min` later than `max` leaves no years) */
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); const c = cells[i]; if (c && !c.disabled) onPick(c.value); return; }
    else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel(); return; }
    else t = extra?.(e, i) ?? null;
    if (t === null) return;
    e.preventDefault(); move(t);
  };
  /* the keys move from the cell that has the focus, however it got there (a press on a disabled one, a screen reader's
     cursor, a script), and it becomes the tab stop */
  return { focus, box, onKeyDown, move, onFocus: setFocusValue };
}
function GridCells({ cells, value, current, focus, onFocus, onPick }: { cells: Cell[]; value: number; current: number; focus: number; onFocus: (v: number) => void; onPick: (v: number) => void }) {
  return (<>{cells.map((c, i) => (
    <div key={c.value} role="option" data-i={i} tabIndex={i === focus ? 0 : -1} className="sg-calendar__cell"
      aria-selected={c.value === value} aria-disabled={c.disabled || undefined} data-current={c.value === current || undefined}
      onFocus={() => onFocus(c.value)} onClick={() => { if (!c.disabled) onPick(c.value); }}><span>{c.label}</span></div>
  ))}</>);
}
function MonthGrid({ months, value, current, label, caption, onPick, onCancel }: { months: Cell[]; value: number; current: number; label: string; caption: string; onPick: (m: number) => void; onCancel: () => void }) {
  const k = useGridKeys(months, value, onPick, onCancel);
  return (
    <div className="sg-calendar__picker">
      <div className="sg-calendar__caption" aria-hidden="true">{caption}</div>
      <div ref={k.box} role="listbox" aria-label={`${caption} · ${label}`} className="sg-calendar__cells" onKeyDown={k.onKeyDown}>
        <GridCells cells={months} value={value} current={current} focus={k.focus} onFocus={k.onFocus} onPick={onPick} />
      </div>
    </div>
  );
}
function YearGrid({ years, value, current, label, pageRef, onEdge, onPick, onCancel }: {
  years: Cell[]; value: number; current: number; label: string; pageRef: { current: (dir: number) => void }; onEdge: (e: { top: boolean; bottom: boolean }) => void;
  onPick: (y: number) => void; onCancel: () => void;
}) {
  const at = Math.max(0, years.findIndex((y) => y.value === value));
  const typed = useRef({ s: '', t: 0 });
  const k = useGridKeys(years, at, onPick, onCancel, (e, i) => {
    if (e.key === 'PageUp') return i - 12;
    if (e.key === 'PageDown') return i + 12;
    if (/^\d$/.test(e.key)) {   /* type-ahead: "198" → 1980, "1975" → 1975 */
      const now = performance.now(), T = typed.current;
      T.s = (now - T.t > 1000 ? '' : T.s) + e.key; T.t = now;
      const hit = years.findIndex((y) => String(y.value).startsWith(T.s.length >= 4 ? T.s : T.s.padEnd(4, '0')) || (T.s.length >= 3 && String(y.value).startsWith(T.s)));
      return hit >= 0 ? hit : null;
    }
    return null;
  });
  const [range, setRange] = useState('');
  /* open with the chosen year in the middle; only on opening: when New Year moves the list, the scroll stays where
     the reader left it (and the focused year in sight, above). While hydrating, the list waits for today: the
     Calendar shows it anew once today is known (a key), which is its opening */
  useIsoLayoutEffect(() => {
    const g = k.box.current, sel = g?.querySelector<HTMLElement>(`[data-i="${at}"]`);
    if (g && sel) g.scrollTop = sel.offsetTop - (g.clientHeight - sel.offsetHeight) / 2;
  }, []);
  /* the caption names the years in sight, again when the list changes */
  useIsoLayoutEffect(() => {
    const g = k.box.current; if (!g) return;
    const label = () => {
      const top = g.scrollTop, bot = top + g.clientHeight, cs = Array.from(g.children) as HTMLElement[];
      const vis = cs.filter((c) => c.offsetTop >= top - 2 && c.offsetTop + c.offsetHeight <= bot + 2);
      if (vis.length) setRange(`${years[+vis[0].dataset.i!].label} – ${years[+vis[vis.length - 1].dataset.i!].label}`);
      const atTop = top <= 0, atBottom = bot >= g.scrollHeight - 1;
      onEdge({ top: atTop, bottom: atBottom });
      /* fade only an edge that has more years behind it (none when everything fits) */
      g.toggleAttribute('data-more-top', !atTop); g.toggleAttribute('data-more-bottom', !atBottom);
    };
    label();
    g.addEventListener('scroll', label, { passive: true });
    pageRef.current = (dir) => {
      const row = (g.children[3] as HTMLElement | undefined)?.offsetTop ?? 52;
      g.scrollBy?.({ top: dir * 4 * row, behavior: prefersReducedMotion(g) ? 'instant' : 'smooth' });
    };
    return () => g.removeEventListener('scroll', label);
  }, [years]);
  return (
    <div className="sg-calendar__picker">
      <div className="sg-calendar__caption" aria-hidden="true">{range}</div>
      <div ref={k.box} role="listbox" aria-label={label} className="sg-calendar__cells sg-calendar__cells--scroll" onKeyDown={k.onKeyDown}>
        <GridCells cells={years} value={value} current={current} focus={k.focus} onFocus={k.onFocus} onPick={onPick} />
      </div>
    </div>
  );
}

/* ================================================================================================ DatePicker */
/* attributes left out of the picker's button: those the picker sets itself and those it takes as options of its own */
type PickerOwned = 'children' | 'type' | 'form' | 'name' | 'value' | 'defaultValue' | 'onChange' | 'placeholder' | 'aria-haspopup' | 'aria-expanded' | 'aria-labelledby' | 'aria-invalid';
export type DatePickerProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, PickerOwned> & Omit<CalendarOptions, 'autoFocus'> & {
  placeholder?: ReactNode;
  /** the visible label above the field; it names the field's button, with the value */
  label?: ReactNode; helperText?: ReactNode; error?: ReactNode | boolean;
  /** the field's accessible name. With `label`, it takes the place of the name the label gives (the label stays
      visible) and must contain the label's text as a word (WCAG 2.5.3): label "B", aria-label "Call to compare (B)";
      the label's text is best at the start. It also names the open panel. Without `label` or `aria-label`, the name is
      "Choose a date" ("날짜 선택" in Korean). The field's button is named by the name, then the date or the placeholder it
      shows; with neither `label` nor `aria-label`, nothing chosen and no `placeholder`, by the placeholder alone
      ("Choose a date") */
  'aria-label'?: string;
  /** the language of `label` and `aria-label` when they are not in the picker's language: words a user or an agent
      wrote, such as a label in Korean on a page in English. Set as `lang` on the label, on the name read from them and
      on the open panel when they name it; the panel's own words (the calendar's) keep the picker's language. Left out, they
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
  /** submits yyyy-mm-dd with forms */
  name?: string;
  /** the form will not submit while no date is chosen: the field then shows `requiredMessage` as its error, until
      one is chosen or the form is reset */
  required?: boolean;
  /** what a required field left empty says when its form is submitted (default "Choose a date"; "날짜를 선택하세요" in
      Korean, from the field's locale) */
  requiredMessage?: string;
  /** the id of the form it belongs to (it submits, validates and resets with it), for a field outside its `<form>`
      (the HTML `form` attribute; default: the form it is in) */
  form?: string;
  /** how the chosen date is written in the field (default: Intl dateStyle 'medium' for the locale) */
  format?: (date: Date) => string;
  placement?: Placement;
  /** how the panel opens: 'popover' beside the field, 'sheet' from the bottom of the screen (a modal Sheet with Cancel),
      or 'auto' (default): a sheet on a narrow touch screen (under 600 px), a popover elsewhere and for a field already
      inside a Sheet, Dialog or Drawer. Decided as it opens. Escape, a swipe or a tap outside closes the sheet and
      leaves the date as it was; `placement` applies only to the popover */
  presentation?: 'auto' | 'popover' | 'sheet';
  /** the id of the field's button */
  id?: string;
  /** class for the field around the button (the button takes the ref and the other attributes) */
  className?: string;
  /** style for the field around the button */
  style?: CSSProperties;
};

const CalendarIcon = () => (
  <svg className="sg-select__chevrons" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="3" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></svg>
);

/** A field that opens a Calendar in an anchored panel, or in a sheet on a narrow touch screen (`presentation`);
    choosing a day closes it and returns focus to the field. In the anchored panel, Tab past its last stop, or
    Shift+Tab before its first, closes it and goes on from the field, as from a popover. */
export const DatePicker = /* @__PURE__ */ forwardRef<HTMLButtonElement, DatePickerProps>(function DatePicker(
  { value, defaultValue = null, onChange, clearable, onClear, placeholder, label, helperText, error: errorProp, disabled, name, required, requiredMessage, form, format, placement = 'bottom-start', presentation = 'auto', locale: localeProp, id, className, style, 'aria-label': ariaLabel, labelLang,
    min, max, isDateDisabled, weekStartsOn, defaultMonth, openTo, monthPicker, 'aria-describedby': appDescribedBy, onClick, ...rest }, ref,
) {
  /* the calendar's options, apart from the button's attributes */
  const calendar = { min, max, isDateDisabled, weekStartsOn, defaultMonth, openTo, monthPicker };
  const [v, setV, resetV] = useDayValue(value, defaultValue, (d) => { if (d) onChange?.(d); else onClear?.(); });
  const [open, setOpen] = useState(false);
  useToday();   /* written again when the time zone changes, so the field shows the day the form submits */
  const trigger = useRef<HTMLButtonElement>(null);
  const barred = useShutWhenDisabled(trigger, open, disabled, () => setOpen(false));
  const triggerRef = useMemo(() => mergeRefs(ref, trigger), [ref]);
  const auto = useStableId('sg-date');
  const fid = id ?? auto;
  const locale = useLocaleOf(localeProp), t = useMessages(locale).date;
  const lightRef = useGlassLight();
  const fmt = useMemo(() => format ?? ((d: Date) => dateFormat(locale, { dateStyle: 'medium' }).format(d)), [format, locale]);
  /* set below, from the form side: a press on the form's reset button is not leaving (the reset closes the panel) */
  const pressingReset = useRef<() => boolean>(() => false);
  const at = usePresentation(presentation);
  const { panel, mounted } = useAnchored(open && !at.sheet, trigger.current, placement, () => { if (!pressingReset.current()) setOpen(false); }, (p) => {
    /* the day, the chosen month or year in a grid, or the first wheel — whatever the calendar opened on */
    focusDate(p);
  }, { tab: 'edge' });
  const words = useMessages(locale);
  const canClear = !!clearable && !disabled && v != null, offersClear = useOffersClear(open, canClear);
  const { missing, nodes: formNodes, pressingReset: pressing } = useFormField({
    control: trigger, required, form, disabled, filled: v != null, message: requiredMessage?.trim() || t.required,
    onReset: () => { resetV(); setOpen(false); },
  });
  pressingReset.current = pressing;
  /* the app's error first; else a required field left empty by a submit says so */
  const error = errorProp || missing;
  const invalid = Boolean(error);
  const help = typeof error === 'string' || (error && typeof error !== 'boolean') ? error : helperText;
  /* a button cannot say it is required (aria-required): its description does */
  const describedBy = cx(help ? `${fid}-help` : undefined, required ? `${fid}-req` : undefined) || undefined;
  const labelEl = useRef<HTMLSpanElement>(null), drawn = useLabelText(labelEl, label), inherited = useContext(LangCtx);
  /* a built-in word in a language other than the field's (English under 'ja-JP' where the app gave no word of its
     own) is marked with its language */
  const fb = (section: object, key: string) => fallbackLang(locale, isSupplied(section, key));
  const n = pickerName(fid, label, ariaLabel, t.choose, v != null, placeholder, labelLang, localeProp, inherited, fb(t, 'choose'));
  const names = n.panel(drawn);
  const contents = (mounted || at.sheet) && (
    <>
      <Calendar {...calendar} locale={locale} value={v} onChange={(d) => { if (!barred()) setV(d); setOpen(false); }} />
      {offersClear && <PickerClear row words={words} locale={locale} can={canClear} onClick={() => { if (!barred()) setV(null); setOpen(false); }} />}
    </>
  );
  return (
    <>
      <div className={cx('sg-field', className)} style={style} lang={localeProp} data-invalid={invalid || undefined} data-disabled={disabled || undefined}>
        {label && <span ref={labelEl} id={n.labelId} className="sg-field__label" lang={labelLang}>{label}</span>}
        {n.own !== null && <span id={n.nameId} hidden lang={n.ownLang}>{n.own}</span>}
        <button ref={triggerRef} {...rest} id={fid} type="button" form={form} className="sg-select" disabled={disabled}
          aria-haspopup="dialog" aria-expanded={open} aria-labelledby={n.button}
          aria-invalid={invalid || undefined} aria-describedby={cx(describedBy, appDescribedBy) || undefined}
          onClick={chain(onClick, () => { if (!open) at.decide(trigger.current, mounted); setOpen((o) => !o); })}>
          <span className="sg-select__value" id={n.valueId}>{v ? <span>{fmt(v)}</span> : <span className="sg-select__placeholder" lang={placeholder == null ? fb(t, 'placeholder') : undefined}>{placeholder ?? t.placeholder}</span>}</span>
          <CalendarIcon />
        </button>
        {help && <span id={`${fid}-help`} className="sg-field__help" lang={!errorProp && missing !== undefined && !requiredMessage?.trim() ? fb(t, 'required') : undefined}>{help}</span>}
        {required && <span id={`${fid}-req`} hidden lang={fb(words, 'required')}>{words.required}</span>}
      </div>
      {/* a disabled field submits nothing, as a disabled native control */}
      {name && <input type="hidden" name={name} form={form} value={v ? toISODate(v) : ''} disabled={disabled} />}
      {formNodes}
      {mounted && (
        <Portal className="sg-portal--passthrough sg-portal--anchored">
          <div ref={mergeRefs(panel, lightRef)} role="dialog" aria-modal="false" {...names.attrs} tabIndex={-1} className={cx('sg-datepicker-panel', glassClass('strong'))} onKeyDown={onPanelTab}>
            <div data-sg-content {...names.content}>
              {contents}
            </div>
          </div>
        </Portal>
      )}
      {at.sheet && <PickerSheet open={open} onCancel={() => setOpen(false)} names={names} lang={localeProp} words={words} locale={locale} first={DATE_STOP} at={at}>{contents}</PickerSheet>}
    </>
  );
});

/* ================================================================================================ ranges (0.4) */
/* the day grid's geometry in the table's own pixels, for the range band. The cells' width is the table's laid-out
   width over seven (fixed layout, no spacing): fractional below the calendar's cap, where offsetWidth rounds and the
   error adds up along a week, and untouched by a scale. A row's top is taken from where the engine draws it:
   offsetTop of a row means different things here (the body is positioned, as it slides between months: Blink
   measures rows from the body, WebKit from the table, and Gecko skips the table in the chain), and adding the body's
   offset by hand drew every strip a row low in Safari. The table may be scaled (a picker's panel blooming), so the
   drawn distance is divided by its scale. sig names the layout from laid-out values only, which no transform
   changes, so a pick mid-bloom does not read as a new geometry and a resize can tell whether to draw again. */
function bandGeometry(tb: HTMLTableSectionElement, table: HTMLElement) {
  const laid = parseFloat(getComputedStyle(table).width);
  const cell = laid > 0 ? laid / 7 : tb.rows[0]?.cells[0]?.offsetWidth || 0;
  const tr = table.getBoundingClientRect(), k = tr.height / (table.offsetHeight || 1) || 1;
  const size = tb.querySelector<HTMLElement>('.sg-day')?.offsetHeight || 36;   /* a day's circle, and the band's height */
  const rowY = Array.from(tb.rows, (r) => table.offsetTop + (r.getBoundingClientRect().top - tr.top) / k + (r.offsetHeight - size) / 2);
  /* the rows from the first one: a row's offsetTop is measured from the body while it has a transform (sliding
     between months) and from the table after, in WebKit, so taken as it is the signature changed when the slide ended
     and the next preview jumped instead of springing */
  const r0 = tb.rows[0]?.offsetTop ?? 0;
  const sig = `${size}/${cell.toFixed(2)}:${table.offsetLeft},${table.offsetTop},${tb.offsetTop}:${Array.from(tb.rows, (r) => `${r.offsetTop - r0}/${r.offsetHeight}`).join(',')}`;
  return { cell, size, rowY, sig };
}

/** a range of days, as RangeCalendar and DateRangePicker choose it */
export type DateRange = {
  /** the first day */
  start: Date;
  /** the last day: the same day as `start`, or later */
  end: Date;
};
/* days between two dates as days on the calendar, whatever their time of day */
const utcDay = (d: Date) => { const t = new Date(0); t.setUTCFullYear(d.getFullYear(), d.getMonth(), d.getDate()); return t.getTime(); };
const spanDays = (a: Date, b: Date) => Math.round((utcDay(b) - utcDay(a)) / 864e5);
/* a range the picker keeps itself is held as two civil keys, as a day is (useDayValue) */
type RangeKeys = { s: number; e: number } | null;
function useRangeValue(value: DateRange | null | undefined, defaultValue: DateRange | null, onChange?: (r: DateRange | null) => void): [DateRange | null, (r: DateRange | null) => void, () => void] {
  const keys = (r: DateRange | null | undefined): RangeKeys | undefined => (r === undefined ? undefined : r && { s: ymd(r.start), e: ymd(r.end) });
  const [k, setK, reset] = useResettable<RangeKeys>(keys(value), keys(defaultValue) ?? null);
  const cb = useRef(onChange);
  useInsertionEffect(() => { cb.current = onChange; });
  return [value === undefined ? k && { start: fromKey(k.s), end: fromKey(k.e) } : value,
    useCallback((r: DateRange | null) => { setK(keys(r) ?? null); cb.current?.(r); }, [setK]), reset];
}

type RangeOptions = {
  value?: DateRange | null; defaultValue?: DateRange | null;
  /** called when both days are chosen */
  onChange?: (range: DateRange) => void;
  /** the first day was chosen (a date) or cleared (null), the second is awaited */
  onPartial?: (start: Date | null) => void;
  /** fewest days from the start to the end (default 0: the end may be the start day; 1 asks for at least one night) */
  minLength?: number;
  /** most days from the start to the end (default: no limit); a day beyond it starts a new range instead */
  maxLength?: number;
  /** how the length is written: 'days' ("3 days", default) or 'nights' ("2 nights"; "2박 3일" in Korean) */
  unit?: 'days' | 'nights';
  /** what the two days are called (check-in / check-out); default "start date" / "end date" (시작일 / 종료일 in Korean), also for a blank one */
  labels?: { start?: string; end?: string };
  /** the line under the days that says what to choose next and how long the range is (default true). It is also
      announced as it changes: with false, neither is there */
  showStatus?: boolean;
  /** deprecated, the old name of `showStatus`, which wins where both are given
      @deprecated use `showStatus` */
  status?: boolean;
  /** how many months to show side by side: 1 (default) or 2. Two need 584 px of width (in a `DateRangePicker`'s
      panel, a window 632 px wide); with less room, or when `min` and `max` are in the same month, one is shown. In a
      container that sizes to its content, give a `RangeCalendar` a width */
  months?: 1 | 2;
};
export type RangeCalendarProps = Omit<CalendarProps, 'value' | 'defaultValue' | 'onChange' | 'openTo'> & RangeOptions;
/* the months a DateRangePicker's panel holds, decided from the window (null: a calendar on the page sizes itself) */
const PanelMonths = /* @__PURE__ */ createContext<1 | 2 | null>(null);

/** A calendar that chooses a start and an end. The first pick is the start; the second, the end (an earlier day, or
    one the range cannot reach — short of `minLength`, past `maxLength` or past a disabled day — starts over; the
    start again completes a one-day range, or clears it when `minLength` is above 0).
    Days between start and end are joined by a band. */
export const RangeCalendar = /* @__PURE__ */ forwardRef<HTMLDivElement, RangeCalendarProps>(function RangeCalendar(
  { value, defaultValue = null, onChange, onPartial, minLength = 0, maxLength = Infinity, unit = 'days', labels, status = true, showStatus: showProp, months: monthsProp = 1, locale: localeProp, min, max, isDateDisabled, className,
    weekStartsOn, autoFocus, defaultMonth, monthPicker, 'aria-label': ariaLabel, ...rest }, ref,
) {
  const showStatus = showProp ?? status;
  const panel = useContext(PanelMonths), months = monthsProp === 2 ? 2 : 1;
  const [v, setV] = useRangeValue(value, defaultValue, onChange as (r: DateRange | null) => void);
  /* only a range being chosen (a first day, or one cleared, its end awaited) is held here, as a civil key (see
     useDayValue); else the days shown are the value's own, so a completed range is drawn and said only once the parent
     has taken it. A new value ends the choosing; the same instants read in a new time zone leave it as it is */
  const [choosing, setChoosing] = useState<{ s: number | null } | null>(null);
  const draft = choosing ? { start: dayOf(choosing.s), end: null } : { start: v ? dayOf(ymd(v.start)) : null, end: v ? dayOf(ymd(v.end)) : null };
  const seen = useRef<string>('');
  useEffect(() => {
    const now = v ? `${v.start.getTime()}/${v.end.getTime()}` : '';
    const same = now === seen.current; seen.current = now;
    if (!same) setChoosing(null);
  }, [v ? ymd(v.start) : 0, v ? ymd(v.end) : 0]);   // eslint-disable-line react-hooks/exhaustive-deps
  const locale = useLocaleOf(localeProp), t = useMessages(locale).date;
  const zone = useToday()?.zone;   /* the status is written again in a new time zone, by a formatter built in it */
  /* a blank label says nothing, so the default stands in (the theme's word, else the built-in one) */
  const S = labels?.start?.trim() ? labels.start : t.rangeStart, E = labels?.end?.trim() ? labels.end : t.rangeEnd;
  const blocked = (d: Date) => Boolean((min && ymd(d) < ymd(min)) || (max && ymd(d) > ymd(max)) || isDateDisabled?.(d));
  /* can d end the range that starts at the draft's start? Long enough, not too long, nothing disabled on the way,
     the start included (`min` or `isDateDisabled` may have changed since it was picked) */
  const reach = (d: Date) => {
    const s0 = draft.start; if (!s0 || draft.end) return false;
    const n = spanDays(s0, d);
    if (n < Math.max(0, minLength) || n > maxLength || blocked(d) || blocked(s0)) return false;
    /* the days between two that `min` and `max` allow are allowed by them too: only the app's own test is left to ask */
    if (isDateDisabled) for (let i = 1; i < n; i++) if (isDateDisabled(addDays(s0, i))) return false;
    return true;
  };
  const asked: RangeCtx['asked'] = useRef(null);
  useEffect(() => { if (asked.current) asked.current.fresh = false; });   /* after the calendar's own effects of the same commit */
  const begin = (d: Date | null) => { setChoosing({ s: keyOf(d) }); onPartial?.(d); };
  const pick = (d: Date) => {
    if (blocked(d)) return;
    if (!draft.start || draft.end) { begin(d); return; }
    if (ymd(d) === ymd(draft.start) && minLength > 0) { begin(null); return; }
    if (reach(d)) { asked.current = { start: ymd(draft.start), end: ymd(d), fresh: true }; setChoosing(null); setV({ start: draft.start, end: d }); return; }
    begin(d);
  };
  const fmtDay = useMemo(() => dateFormat(locale, { month: 'short', day: 'numeric', weekday: 'short' }), [locale, zone]);
  const length = (a: Date, b: Date) => (unit === 'nights' ? t.nights(spanDays(a, b)) : t.days(spanDays(a, b) + 1));
  const line = !draft.start ? t.pickNext(S)
    : !draft.end ? `${t.partial(S, fmtDay.format(draft.start))} · ${t.pickNext(E)}`
    : `${formatRange(fmtDay, draft.start, draft.end)} · ${length(draft.start, draft.end)}`;
  /* the context's pick calls the latest one, with this render's setter and onPartial */
  const latestPick = useLatest(pick);
  const ctx = useMemo<RangeCtx>(() => ({ start: draft.start, end: draft.end, pick: (d: Date) => latestPick.current(d), reach, starts: S, ends: E, months, room: panel, asked }),
    [draft.start ? ymd(draft.start) : 0, draft.end ? ymd(draft.end) : 0, minLength, maxLength, S, E, min ? ymd(min) : 0, max ? ymd(max) : 0, isDateDisabled, zone, months, panel]);   /* its days are Dates of this zone */
  return (
    /* two months on the page: the calendar fills its container up to the pair's width and is the container its
       stylesheet asks (the second month shows when it holds both) */
    <div ref={ref} {...rest} className={cx('sg-rangecalendar', className)} lang={localeProp ?? rest.lang} data-fit={months === 2 && panel === null ? '' : undefined}>
      <RangeContext.Provider value={ctx}>
        <Calendar weekStartsOn={weekStartsOn} autoFocus={autoFocus} defaultMonth={defaultMonth} monthPicker={monthPicker} aria-label={ariaLabel} locale={locale} min={min} max={max} isDateDisabled={isDateDisabled} value={draft.start} />
      </RangeContext.Provider>
      {showStatus && <p className="sg-calendar__status" aria-live="polite" data-done={draft.end ? '' : undefined}>{line}</p>}
    </div>
  );
});

/* "11월 20일 (목) ~ 22일 (토)": the locale's own way of writing a span, where it has one */
function formatRange(f: Intl.DateTimeFormat, a: Date, b: Date) {
  const r = (f as Intl.DateTimeFormat & { formatRange?: (x: Date, y: Date) => string }).formatRange;
  return r ? r.call(f, a, b) : `${f.format(a)} – ${f.format(b)}`;
}

export type DateRangePickerProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, PickerOwned> & Omit<CalendarOptions, 'value' | 'defaultValue' | 'onChange' | 'openTo' | 'autoFocus'> & Omit<RangeOptions, 'showStatus' | 'status' | 'onPartial' | 'months'> & {
  placeholder?: ReactNode;
  /** the visible label above the field; it names the field's button, with the value */
  label?: ReactNode; helperText?: ReactNode; error?: ReactNode | boolean;
  /** the field's accessible name. With `label`, it takes the place of the name the label gives (the label stays
      visible) and must contain the label's text as a word (WCAG 2.5.3): label "B", aria-label "Call to compare (B)";
      the label's text is best at the start. It also names the open panel. Without `label` or `aria-label`, the name is
      "Choose dates" ("기간 선택" in Korean). The field's button is named by the name, then the range or the placeholder it
      shows; with neither `label` nor `aria-label`, nothing chosen and no `placeholder`, by the placeholder alone
      ("Choose dates") */
  'aria-label'?: string;
  /** the language of `label` and `aria-label` when they are not in the picker's language: words a user or an agent
      wrote, such as a label in Korean on a page in English. Set as `lang` on the label, on the name read from them and
      on the open panel when they name it; the panel's own words (the calendar's) keep the picker's language. Left out, they
      are read in the picker's language, like everything else in it. A BCP 47 tag, such as 'ko' */
  labelLang?: string;
  /** how many months the panel shows side by side: 1 (default) or 2. A sheet always shows one; two need a window at
      least 632 px wide, and with less room, or when `min` and `max` are in the same month, one is shown */
  months?: 1 | 2;
  disabled?: boolean;
  /** shows a Clear button when the panel opens with a value (default false). Pressing it empties the field (a
      controlled one: see `onClear`), closes the panel and calls `onClear`; it is unavailable if the value goes while
      the panel is open. A `required` field can be cleared too, and shows `requiredMessage` when its form is submitted */
  clearable?: boolean;
  /** called when Clear is pressed (`onChange` is not: it only receives chosen values). An uncontrolled field empties
      itself; for a controlled one, set `value` to null here */
  onClear?: () => void;
  /** submits the range with forms as an ISO 8601 interval, yyyy-mm-dd/yyyy-mm-dd */
  name?: string;
  /** the form will not submit while no complete range (both days) is chosen: the field then shows `requiredMessage`
      as its error, until one is chosen or the form is reset */
  required?: boolean;
  /** what a required field left empty says when its form is submitted (default "Choose a start and end date";
      "시작일과 종료일을 선택하세요" in Korean, from the field's locale) */
  requiredMessage?: string;
  /** the id of the form it belongs to (it submits, validates and resets with it), for a field outside its `<form>`
      (the HTML `form` attribute; default: the form it is in) */
  form?: string;
  /** how the range is written in the field (default: the locale's short span); its length always follows */
  format?: (range: DateRange) => string;
  placement?: Placement;
  /** how the panel opens: 'popover' beside the field, 'sheet' from the bottom of the screen (a modal Sheet with Cancel),
      or 'auto' (default): a sheet on a narrow touch screen (under 600 px), a popover elsewhere and for a field already
      inside a Sheet, Dialog or Drawer. Decided as it opens. Escape, a swipe or a tap outside closes the sheet and
      leaves the range as it was; `placement` applies only to the popover */
  presentation?: 'auto' | 'popover' | 'sheet';
  /** the id of the field's button */
  id?: string;
  /** class for the field around the button (the button takes the ref and the other attributes) */
  className?: string;
  /** style for the field around the button */
  style?: CSSProperties;
};

/** A field that opens a RangeCalendar in an anchored panel, or in a sheet on a narrow touch screen (`presentation`).
    Choosing the end closes it with the new range. Before then, Escape, a click outside, a swipe down on the sheet, or
    Tab out of the anchored panel (past its last stop, or Shift+Tab before its first, as from a popover) leaves the
    range as it was. */
export const DateRangePicker = /* @__PURE__ */ forwardRef<HTMLButtonElement, DateRangePickerProps>(function DateRangePicker(
  { value, defaultValue = null, onChange, clearable, onClear, placeholder, label, helperText, error: errorProp, disabled, name, required, requiredMessage, form, format, placement = 'bottom-start', presentation = 'auto', locale: localeProp, unit = 'days', id, className, style, 'aria-label': ariaLabel, labelLang,
    min, max, isDateDisabled, weekStartsOn, defaultMonth, monthPicker, minLength, maxLength, labels, months, 'aria-describedby': appDescribedBy, onClick, ...rest }, ref,
) {
  /* the calendar's options, apart from the button's attributes */
  const range = { min, max, isDateDisabled, weekStartsOn, defaultMonth, monthPicker, minLength, maxLength, labels, months };
  const [v, setV, resetV] = useRangeValue(value, defaultValue, (r) => { if (r) onChange?.(r); else onClear?.(); });
  const [open, setOpenNow] = useState(false);
  /* two months when asked for and the window holds them: the days' 584 px, the panel's padding and the margin a placed
     panel keeps from the window's edges (12 px each side, each); decided as it opens, before it is placed and focused,
     and again when the window is resized */
  const wide = () => typeof window !== 'undefined' && window.innerWidth >= PAIR_WIDTH + 48;
  const [roomy, setRoomy] = useState(false);
  /* each opening gets a calendar of its own: one reopened while the panel is still leaving does not carry the first day
     of a range the last opening dropped */
  const [opening, setOpening] = useState(0);
  useEffect(() => {
    if (!open || range.months !== 2) return;
    const on = () => setRoomy(wide());
    on();   /* also now: months may have become 2 while it was open, at a width taken when it opened */
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [open, range.months]);
  /* the close that follows a finished range: cancelled by any other open or close (and on unmount), so a quick
     reopen is not shut by the earlier choice's timer */
  const closing = useRef(0);
  const setOpen = (o: boolean | ((was: boolean) => boolean)) => { clearTimeout(closing.current); setOpenNow(o); };
  useEffect(() => () => clearTimeout(closing.current), []);
  const trigger = useRef<HTMLButtonElement>(null);
  const barred = useShutWhenDisabled(trigger, open, disabled, () => setOpen(false));
  const triggerRef = useMemo(() => mergeRefs(ref, trigger), [ref]);
  const auto = useStableId('sg-range');
  const fid = id ?? auto;
  const locale = useLocaleOf(localeProp), t = useMessages(locale).date;
  const lightRef = useGlassLight();
  /* written again in a new time zone, by a formatter built in it, so the field shows the days the form submits */
  const zone = useToday()?.zone;
  const fmtDay = useMemo(() => dateFormat(locale, { month: 'short', day: 'numeric', weekday: 'short' }), [locale, zone]);
  const text = (r: DateRange) => format ? format(r) : formatRange(fmtDay, r.start, r.end);
  const length = (r: DateRange) => (unit === 'nights' ? t.nights(spanDays(r.start, r.end)) : t.days(spanDays(r.start, r.end) + 1));
  /* set below, from the form side: a press on the form's reset button is not leaving (the reset closes the panel) */
  const pressingReset = useRef<() => boolean>(() => false);
  const at = usePresentation(presentation);
  const { panel, mounted } = useAnchored(open && !at.sheet, trigger.current, placement, () => { if (!pressingReset.current()) setOpen(false); }, (p) => {
    focusDate(p);
  }, { tab: 'edge' });
  const words = useMessages(locale);
  const canClear = !!clearable && !disabled && v != null, offersClear = useOffersClear(open, canClear);
  const { missing, nodes: formNodes, pressingReset: pressing } = useFormField({
    control: trigger, required, form, disabled, filled: v != null, message: requiredMessage?.trim() || t.requiredRange,
    onReset: () => { resetV(); clearTimeout(closing.current); setOpen(false); },
  });
  pressingReset.current = pressing;
  /* the app's error first; else a required field left empty by a submit says so */
  const error = errorProp || missing;
  const invalid = Boolean(error);
  const help = typeof error === 'string' || (error && typeof error !== 'boolean') ? error : helperText;
  /* a button cannot say it is required (aria-required): its description does */
  const describedBy = cx(help ? `${fid}-help` : undefined, required ? `${fid}-req` : undefined) || undefined;
  const labelEl = useRef<HTMLSpanElement>(null), drawn = useLabelText(labelEl, label), inherited = useContext(LangCtx);
  const fb = (section: object, key: string) => fallbackLang(locale, isSupplied(section, key));
  const n = pickerName(fid, label, ariaLabel, t.chooseRange, v != null, placeholder, labelLang, localeProp, inherited, fb(t, 'chooseRange'));
  const names = n.panel(drawn);
  const contents = (mounted || at.sheet) && (
    <>
      <PanelMonths.Provider value={range.months === 2 && roomy && !at.sheet ? 2 : 1}>
      <RangeCalendar key={opening} {...range} unit={unit} locale={locale} value={v}
        onChange={(r) => { if (barred()) return; setV(r); clearTimeout(closing.current); closing.current = window.setTimeout(() => setOpenNow(false), timing.closeAfterChoice); /* let the band fill before it closes */ }} />
      </PanelMonths.Provider>
      {offersClear && <PickerClear row words={words} locale={locale} can={canClear} onClick={() => { if (!barred()) setV(null); setOpen(false); }} />}
    </>
  );
  return (
    <>
      <div className={cx('sg-field', className)} style={style} lang={localeProp} data-invalid={invalid || undefined} data-disabled={disabled || undefined}>
        {label && <span ref={labelEl} id={n.labelId} className="sg-field__label" lang={labelLang}>{label}</span>}
        {n.own !== null && <span id={n.nameId} hidden lang={n.ownLang}>{n.own}</span>}
        <button ref={triggerRef} {...rest} id={fid} type="button" form={form} className="sg-select" disabled={disabled}
          aria-haspopup="dialog" aria-expanded={open} aria-labelledby={n.button}
          aria-invalid={invalid || undefined} aria-describedby={cx(describedBy, appDescribedBy) || undefined}
          onClick={chain(onClick, () => { if (!open) { at.decide(trigger.current, mounted); setRoomy(wide()); setOpening((n) => n + 1); } setOpen((o) => !o); })}>
          <span className="sg-select__value" id={n.valueId}>{v
            ? <><span>{text(v)}</span><span className="sg-select__meta" lang={fb(t, unit === 'nights' ? 'nights' : 'days')}>{length(v)}</span></>
            : <span className="sg-select__placeholder" lang={placeholder == null ? fb(t, 'chooseRange') : undefined}>{placeholder ?? t.chooseRange}</span>}</span>
          <CalendarIcon />
        </button>
        {help && <span id={`${fid}-help`} className="sg-field__help" lang={!errorProp && missing !== undefined && !requiredMessage?.trim() ? fb(t, 'requiredRange') : undefined}>{help}</span>}
        {required && <span id={`${fid}-req`} hidden lang={fb(words, 'required')}>{words.required}</span>}
      </div>
      {name && <input type="hidden" name={name} form={form} value={v ? `${toISODate(v.start)}/${toISODate(v.end)}` : ''} disabled={disabled} />}
      {formNodes}
      {mounted && (
        <Portal className="sg-portal--passthrough sg-portal--anchored">
          <div ref={mergeRefs(panel, lightRef)} role="dialog" aria-modal="false" {...names.attrs} tabIndex={-1} className={cx('sg-datepicker-panel', glassClass('strong'))} onKeyDown={onPanelTab}>
            <div data-sg-content {...names.content}>
              {contents}
            </div>
          </div>
        </Portal>
      )}
      {at.sheet && <PickerSheet open={open} onCancel={() => setOpen(false)} names={names} lang={localeProp} words={words} locale={locale} first={DATE_STOP} at={at}>{contents}</PickerSheet>}
    </>
  );
});
